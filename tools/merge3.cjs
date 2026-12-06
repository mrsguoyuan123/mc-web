const fs = require('fs')
const path = require('path')

const root = path.resolve(__dirname, '..')
const generatedDir = path.join(root, 'src', 'api', 'generated')
const modulesDir = path.join(root, 'src', 'api', 'modules')
const methodPrefixes = ['// GET ', '// POST ', '// PUT ', '// PATCH ', '// DELETE ']

function getFunctionName(blockText) {
  const match = blockText.match(/export\s+function\s+([A-Za-z_$][\w$]*)\s*\(/)
  return match ? match[1] : null
}

function collectExistingFunctionNames(source) {
  const names = new Set()

  const functionMatches = source.matchAll(/export\s+function\s+([A-Za-z_$][\w$]*)\s*\(/g)
  for (const match of functionMatches) {
    names.add(match[1])
  }

  const exportBlockMatches = source.matchAll(/export\s*\{([\s\S]*?)\}/g)
  for (const blockMatch of exportBlockMatches) {
    const exportedNames = blockMatch[1]
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean)
      .map((item) => item.split(/\s+as\s+/)[0].trim())

    for (const name of exportedNames) {
      if (/^[A-Za-z_$][\w$]*$/.test(name)) {
        names.add(name)
      }
    }
  }

  return names
}

function parseGeneratedBlocks(source) {
  const lines = source.split(/\r?\n/)
  const blocks = []
  let current = null

  for (const line of lines) {
    if (current === null && methodPrefixes.some((prefix) => line.startsWith(prefix))) {
      current = [line]
      continue
    }

    if (current !== null) {
      current.push(line)
      if (line === '}') {
        const blockText = current.join('\n')
        const name = getFunctionName(blockText)
        if (name) {
          blocks.push({ name, text: blockText })
        }
        current = null
      }
    }
  }

  return blocks
}

function mergeFile(generatedFile) {
  const fileName = path.basename(generatedFile)
  if (fileName === 'index.js') {
    return
  }

  const targetFile = path.join(modulesDir, fileName)
  if (!fs.existsSync(targetFile)) {
    console.log(`${fileName} : 模块文件不存在，跳过`)
    return
  }

  const generatedSource = fs.readFileSync(generatedFile, 'utf8')
  const targetSource = fs.readFileSync(targetFile, 'utf8')
  const existingNames = collectExistingFunctionNames(targetSource)
  const generatedBlocks = parseGeneratedBlocks(generatedSource)
  const blocksToAdd = generatedBlocks.filter((block) => !existingNames.has(block.name))

  if (blocksToAdd.length === 0) {
    console.log(`${fileName} : 无新增函数`)
    return
  }

  const appendix = [
    '/* ===== merge3 ===== */',
    blocksToAdd.map((block) => block.text).join('\n\n')
  ].join('\n')

  const nextSource = `${targetSource.replace(/\s*$/, '')}\n\n${appendix}\n`
  fs.writeFileSync(targetFile, nextSource, 'utf8')
  console.log(`${fileName} : 追加 ${blocksToAdd.length} 个函数`)
}

const generatedFiles = fs
  .readdirSync(generatedDir)
  .filter((fileName) => fileName.endsWith('.js'))
  .map((fileName) => path.join(generatedDir, fileName))
  .sort()

for (const generatedFile of generatedFiles) {
  mergeFile(generatedFile)
}
