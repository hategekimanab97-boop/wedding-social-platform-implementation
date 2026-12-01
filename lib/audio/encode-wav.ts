export function encodeWav(
  chunks: readonly Float32Array[],
  sourceSampleRate: number,
  maxDurationSeconds: number,
): Blob {
  const sourceFrameCount = chunks.reduce((total, chunk) => total + chunk.length, 0)
  if (sourceFrameCount === 0 || !Number.isFinite(sourceSampleRate) || sourceSampleRate <= 0) {
    throw new Error('No audio samples were recorded.')
  }

  const sampleRate = Math.min(16000, Math.round(sourceSampleRate))
  const frameCount = Math.min(
    Math.round((sourceFrameCount * sampleRate) / sourceSampleRate),
    sampleRate * maxDurationSeconds,
  )
  const dataSize = frameCount * 2
  const buffer = new ArrayBuffer(44 + dataSize)
  const view = new DataView(buffer)
  const writeText = (offset: number, value: string) => {
    for (let index = 0; index < value.length; index += 1) {
      view.setUint8(offset + index, value.charCodeAt(index))
    }
  }

  writeText(0, 'RIFF')
  view.setUint32(4, 36 + dataSize, true)
  writeText(8, 'WAVE')
  writeText(12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * 2, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  writeText(36, 'data')
  view.setUint32(40, dataSize, true)

  const wav = new Int16Array(buffer, 44)
  let chunkIndex = 0
  let offsetInChunk = 0
  let sourceIndex = 0

  for (let outputIndex = 0; outputIndex < frameCount; outputIndex += 1) {
    const sourcePosition = (outputIndex * sourceSampleRate) / sampleRate
    const leftIndex = Math.floor(sourcePosition)
    const rightIndex = Math.min(leftIndex + 1, sourceFrameCount - 1)
    while (sourceIndex < leftIndex) {
      offsetInChunk += 1
      sourceIndex += 1
      if (offsetInChunk >= chunks[chunkIndex].length) {
        chunkIndex += 1
        offsetInChunk = 0
      }
    }
    const left = chunks[chunkIndex][offsetInChunk]
    let right = left
    if (rightIndex !== leftIndex) {
      right =
        offsetInChunk + 1 < chunks[chunkIndex].length
          ? chunks[chunkIndex][offsetInChunk + 1]
          : chunks[chunkIndex + 1][0]
    }
    const fraction = sourcePosition - leftIndex
    const sample = Math.max(-1, Math.min(1, left + (right - left) * fraction))
    wav[outputIndex] = sample < 0 ? sample * 0x8000 : sample * 0x7fff
  }

  return new Blob([buffer], { type: 'audio/wav' })
}
