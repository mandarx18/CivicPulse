import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { app } from '../src/app.js'

let server
let baseUrl

before(async () => {
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', resolve)
  })
  baseUrl = `http://127.0.0.1:${server.address().port}`
})

after(async () => {
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()))
})

test('health endpoint remains available', async () => {
  const response = await fetch(`${baseUrl}/api/health`)
  assert.equal(response.status, 200)
  assert.equal((await response.json()).ok, true)
})

test('admin API rejects a request without authentication', async () => {
  const response = await fetch(`${baseUrl}/api/admin/issues`)
  assert.equal(response.status, 401)
})

test('worker API rejects a request without authentication', async () => {
  const response = await fetch(`${baseUrl}/api/worker/tasks`)
  assert.equal(response.status, 401)
})

test('analysis rejects a missing photo', async () => {
  const response = await fetch(`${baseUrl}/api/reports/analyze`, { method: 'POST' })
  assert.equal(response.status, 400)
  assert.match((await response.json()).error, /Photo is required/)
})

test('analysis rejects invalid GPS before contacting AI', async () => {
  const form = new FormData()
  form.append('photo', new Blob(['not-a-real-image'], { type: 'image/jpeg' }), 'test.jpg')
  form.append('lat', '999')
  form.append('lng', '76.6')
  const response = await fetch(`${baseUrl}/api/reports/analyze`, { method: 'POST', body: form })
  assert.equal(response.status, 400)
  assert.equal((await response.json()).error, 'Invalid request data')
})

test('upload rejects unsupported file types', async () => {
  const form = new FormData()
  form.append('photo', new Blob(['plain text'], { type: 'text/plain' }), 'test.txt')
  form.append('lat', '12.9')
  form.append('lng', '77.6')
  const response = await fetch(`${baseUrl}/api/reports/analyze`, { method: 'POST', body: form })
  assert.equal(response.status, 400)
  assert.match((await response.json()).error, /JPEG, PNG, or WebP/)
})

test('unknown API route returns structured 404', async () => {
  const response = await fetch(`${baseUrl}/api/not-a-route`)
  assert.equal(response.status, 404)
  assert.equal((await response.json()).error, 'API route not found')
})
