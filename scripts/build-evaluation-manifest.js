import { readdir, writeFile } from 'node:fs/promises'
import path from 'node:path'

const root = path.resolve('evaluation/images')
const groups = {
  pothole: ['pothole', 'road_damage'],
  streetlight: ['streetlight'],
  garbage_or_dumping: ['garbage_overflow', 'illegal_dumping'],
  waterlogging_or_sewage: ['waterlogging', 'sewage'],
  invalid_indoor: ['other'],
  invalid_blur: ['other'],
}

const records = []
for (const [group, acceptedCategories] of Object.entries(groups)) {
  const names = (await readdir(path.join(root, group)))
    .filter((name) => /\.(jpe?g|png|webp)$/i.test(name))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))

  names.forEach((name, index) => {
    const labels = group === 'streetlight' && name === 'images (8).jpeg'
      ? ['other']
      : acceptedCategories
    records.push({
      id: `${group}-${String(index + 1).padStart(2, '0')}`,
      image: `images/${group}/${name}`,
      labelGroup: group,
      acceptedCategories: labels,
    })
  })
}

await writeFile(
  path.resolve('evaluation/manifest.json'),
  `${JSON.stringify({ version: 1, totalImages: records.length, records }, null, 2)}\n`,
)

console.log(`Created evaluation/manifest.json with ${records.length} labelled images.`)
