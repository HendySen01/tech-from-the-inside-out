import functionCallExample from '../../shared/teaching/examples/lesson-09-lab.json' with { type: 'json' }
import inventoryExample from '../../shared/teaching/examples/inventory-lab.json' with { type: 'json' }
import treeExample from '../../shared/teaching/examples/inventory-tree.json' with { type: 'json' }
import { teachingBlock } from '../../shared/teaching/schema.ts'

const functionCall = teachingBlock.parse(functionCallExample)
const inventory = teachingBlock.parse(inventoryExample)
const inventoryTree = teachingBlock.parse(treeExample)
if (
  functionCall.type !== 'configured-lab' ||
  inventory.type !== 'configured-lab' ||
  inventoryTree.type !== 'configured-diagram'
)
  throw new Error('声明式教学示例与注册组件不一致。')

export const configuredExamples = { functionCall, inventory, inventoryTree }
