import { generationOutputSchema } from './protocol.ts'

type Schema = Record<string, unknown>

// The provider describes json_schema but does not publish a complete keyword matrix.
// Keep local Zod as the authority for positional tuples, bounds and refinements.
function project(schema: Schema): Schema {
  if ('$ref' in schema) throw new Error('Responses 投影需要内联的生成 Schema。')
  const wire: Schema = {}
  for (const key of [
    'type',
    'required',
    'additionalProperties',
    'enum',
  ] as const) {
    if (key in schema) wire[key] = schema[key]
  }
  if ('const' in schema) wire.enum = [schema.const]
  if (schema.properties) {
    wire.properties = Object.fromEntries(
      Object.entries(schema.properties as Record<string, Schema>).map(
        ([name, property]) => [name, project(property)],
      ),
    )
  }
  const variants = schema.anyOf ?? schema.oneOf
  if (Array.isArray(variants)) wire.anyOf = variants.map(project)
  if (schema.items && typeof schema.items === 'object')
    wire.items = project(schema.items as Schema)
  if (Array.isArray(schema.prefixItems)) {
    const values = [
      ...new Map(
        schema.prefixItems
          .map(project)
          .map((element) => [JSON.stringify(element), element]),
      ).values(),
    ]
    wire.items = values.length === 1 ? values[0] : { anyOf: values }
  }
  return wire
}

export function responsesOutputSchema(singleBlock: boolean, schema?: Schema) {
  return project(schema ?? generationOutputSchema(singleBlock))
}
