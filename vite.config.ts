import vue from '@vitejs/plugin-vue'
import { toNodeHandler } from 'better-auth/node'
import { defineConfig, loadEnv, type Connect } from 'vite'
import { createAuthEndpoint } from './server/auth/http.ts'
import { localClientIpHeader } from './server/auth/runtime.ts'
import { createCoursesEndpoint } from './server/courses.ts'
import { transactionDatabaseProvider } from './server/db/transactional.ts'
import { createLearningEndpoint } from './server/learning/http.ts'
import { lessonFeedback } from './server/teaching/feedback.ts'
import { createStudioEndpoint } from './server/course-generation/studio-http.ts'
import { createPublishedLessonEndpoint } from './server/teaching/published.ts'

export default defineConfig(({ mode, command, isPreview }) => {
  const env = loadEnv(mode, process.cwd(), [
    'DATABASE_URL',
    'NEON_DEVELOPMENT_BRANCH_ID',
    'BETTER_AUTH_',
  ])
  const handle = createCoursesEndpoint(env)
  const database = transactionDatabaseProvider(env)
  const handleAuth = toNodeHandler(createAuthEndpoint(env, database))
  const handleLearning = toNodeHandler(createLearningEndpoint(env, database))
  const deepSeekKey =
    command === 'serve' && !isPreview
      ? loadEnv('course-generation', process.cwd(), 'DEEPSEEK_API_KEY')
          .DEEPSEEK_API_KEY
      : undefined
  const handleStudio = toNodeHandler(
    createStudioEndpoint(env, database, undefined, deepSeekKey),
  )
  const publishedLesson = createPublishedLessonEndpoint(env, database)
  const handlePublished = toNodeHandler(publishedLesson)
  const handleFeedback = toNodeHandler(async (request) =>
    new URL(request.url).searchParams.get('course') === 'studio-test'
      ? publishedLesson(request, true)
      : lessonFeedback(request),
  )
  const apiMiddleware: Connect.NextHandleFunction = async (
    request,
    response,
    next,
  ) => {
    const path = request.url?.split('?')[0]
    if (path === '/api/studio') return handleStudio(request, response)
    if (path === '/api/published-lesson')
      return handlePublished(request, response)
    if (path === '/api/lesson-feedback') {
      await handleFeedback(request, response)
      return
    }
    if (path === '/api/learning') {
      await handleLearning(request, response)
      return
    }
    if (path === '/api/auth' || path?.startsWith('/api/auth/')) {
      request.headers[localClientIpHeader] = request.socket.remoteAddress
      await handleAuth(request, response)
      return
    }
    if (path !== '/api/courses') return next()
    const result = await handle(request.method ?? 'GET')
    response.statusCode = result.status
    result.headers.forEach((value, name) => response.setHeader(name, value))
    response.end(await result.text())
  }

  return {
    envPrefix: [],
    server: {
      strictPort: true,
      watch: { ignored: ['**/.cache/**'] },
      fs: {
        deny: [
          '.env',
          '.env.*',
          '*.{crt,pem}',
          '**/.git/**',
          '**/server/**',
          '**/api/**',
          '**/scripts/**',
          '**/drizzle/**',
          '**/.cache/**',
        ],
      },
    },
    plugins: [
      vue(),
      {
        name: 'local-api',
        configureServer(server) {
          server.middlewares.use(apiMiddleware)
        },
        configurePreviewServer(server) {
          server.middlewares.use(apiMiddleware)
        },
      },
    ],
  }
})
