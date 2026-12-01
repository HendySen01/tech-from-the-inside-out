import vue from '@vitejs/plugin-vue'
import { defineConfig, loadEnv, type Connect } from 'vite'
import { createCoursesEndpoint } from './server/courses.ts'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), [
    'DATABASE_URL',
    'NEON_DEVELOPMENT_BRANCH_ID',
  ])
  const handle = createCoursesEndpoint(env)
  const coursesMiddleware: Connect.NextHandleFunction = async (
    request,
    response,
    next,
  ) => {
    if (request.url?.split('?')[0] !== '/api/courses') return next()
    const result = await handle(request.method ?? 'GET')
    response.statusCode = result.status
    result.headers.forEach((value, name) => response.setHeader(name, value))
    response.end(await result.text())
  }

  return {
    envPrefix: [],
    server: {
      fs: {
        deny: [
          '.env',
          '.env.*',
          '*.{crt,pem}',
          '**/.git/**',
          '**/server/**',
          '**/api/**',
          '**/scripts/**',
          '**/.cache/**',
        ],
      },
    },
    plugins: [
      vue(),
      {
        name: 'local-course-api',
        configureServer(server) {
          server.middlewares.use(coursesMiddleware)
        },
        configurePreviewServer(server) {
          server.middlewares.use(coursesMiddleware)
        },
      },
    ],
  }
})
