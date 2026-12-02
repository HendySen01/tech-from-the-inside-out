import { parseArgs } from 'node:util'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
import { startStudio } from '../server/course-generation/studio.ts'

const { values } = parseArgs({
  options: {
    port: { type: 'string', default: '4282' },
    'allow-paid': { type: 'boolean' },
    'with-learning': { type: 'boolean' },
    'learning-host': { type: 'string', default: 'localhost' },
    'learning-port': { type: 'string', default: '5173' },
  },
})
const port = Number(values.port)
if (!Number.isInteger(port) || port < 0 || port > 65535)
  throw new Error('端口无效。')
const learningPort = Number(values['learning-port'])
const host = values['learning-host']!
if (
  !['localhost', '127.0.0.1'].includes(host) ||
  !Number.isInteger(learningPort) ||
  learningPort < 1 ||
  learningPort > 65535
)
  throw new Error('学习网站需要使用有效的本机主机名与端口。')
if (values['with-learning'] && values['allow-paid'])
  throw new Error('统一开发启动使用离线 Mock。')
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
const learning = values['with-learning']
  ? await createServer({
      server: { host, port: learningPort, strictPort: true },
    })
  : undefined
const studio = await (async () => {
  try {
    await learning?.listen()
    return await startStudio({
      root: fileURLToPath(
        new URL('../.cache/course-generation/', import.meta.url),
      ),
      port,
      allowPaid: values['allow-paid'],
    })
  } catch (error) {
    await learning?.close()
    throw error
  }
})()
if (learning) learning.printUrls()
console.log(
  'Course Studio · ' + (values['allow-paid'] ? '允许 DeepSeek' : '离线 Mock'),
)
console.log('作者访问链接 ' + studio.authorUrl)
const stop = () => {
  studio.abort()
  studio.server.close()
  void learning?.close()
}
process.once('SIGINT', stop)
process.once('SIGTERM', stop)
