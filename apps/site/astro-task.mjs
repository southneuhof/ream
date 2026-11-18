import { build, dev } from 'astro'

const task = process.argv[2]
if (task === 'build') await build({})
else if (task === 'dev') await dev({})
else throw new Error('Use the dev or build task.')
