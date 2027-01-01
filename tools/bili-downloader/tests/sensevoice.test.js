// 跑真实的 Python 子进程和内嵌脚本。替身只代替权重加载和推理。
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const { runPython } = require('../core')

const py = ['python3', 'python'].find(p => spawnSync(p, ['-V']).status === 0)

test('SenseVoice：只给转写子进程补工具路径，区分解码失败和静音', { skip: !py }, async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), '转写 测试-'))
  const prev = process.env.PYTHONPATH
  const parentPath = process.env.PATH
  t.after(() => {
    if (prev == null) delete process.env.PYTHONPATH
    else process.env.PYTHONPATH = prev
    fs.rmSync(dir, { recursive: true, force: true })
  })
  fs.writeFileSync(path.join(dir, 'funasr.py'), `
import os

class AutoModel:
    def __init__(self, **kw):
        pass

    def generate(self, input, **kw):
        if input == 'broken':
            raise FileNotFoundError('missing ffmpeg')
        if input == 'bad-video':
            raise RuntimeError('ffmpeg banner' + chr(10) + 'invalid media')
        if input == 'silent':
            return []
        return [{'text': os.environ['PATH']}]
`)
  process.env.PYTHONPATH = dir
  async function transcribe(file, ffmpeg) {
    let raw = ''
    await runPython({ py, ffmpeg, engine: 'sensevoice', args: ['', file], onChunk: s => { raw += s } })
    return raw
  }

  const tool = path.join(dir, 'ffmpeg')
  assert.ok((await transcribe('clip', tool)).includes(dir + path.delimiter + parentPath))
  assert.ok(!(await transcribe('clip', 'ffmpeg')).includes(dir + path.delimiter))
  assert.equal(process.env.PATH, parentPath)
  await assert.rejects(transcribe('broken', tool), /FileNotFoundError: missing ffmpeg/)
  await assert.rejects(transcribe('bad-video', tool), /RuntimeError: invalid media$/)
  assert.equal(await transcribe('silent', tool), '\x1esilent\x1f\x1f\n')
})
