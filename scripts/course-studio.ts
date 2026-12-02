import { parseArgs } from 'node:util'
import { fileURLToPath } from 'node:url'
import { startStudio } from '../server/course-generation/studio.ts'

const { values } = parseArgs({
  options: {
    port: { type: 'string', default: '4282' },
    'allow-paid': { type: 'boolean' },
  },
})
const port = Number(values.port)
if (!Number.isInteger(port) || port < 0 || port > 65535)
  throw new Error('端口无效。')
if (values['allow-paid']) {
  try {
    process.loadEnvFile(
      fileURLToPath(
        new URL('../.env.course-generation.local', import.meta.url),
      ),
    )
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
  }
}
const studio = await startStudio({
  root: fileURLToPath(new URL('../.cache/course-generation/', import.meta.url)),
  port,
  allowPaid: values['allow-paid'],
})
console.log(
  'Course Studio · ' + (values['allow-paid'] ? '允许 DeepSeek' : '离线 Mock'),
)
console.log('作者访问链接 ' + studio.authorUrl)
const stop = () => {
  studio.abort()
  studio.server.close()
}
process.once('SIGINT', stop)
process.once('SIGTERM', stop)
