import { createCoursesEndpoint } from '../server/courses.ts'

const handle = createCoursesEndpoint(process.env)

export default {
  fetch(request: Request) {
    return handle(request.method)
  },
}
