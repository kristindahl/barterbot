export async function photo(file, limit = 960) {
  if (file.size > 12000000 || !/^image\/(png|jpeg|webp)$/.test(file.type))
    throw Error('Use a JPG, PNG or WebP up to 12 MB.')
  const bmp = await createImageBitmap(file)
  const c = document.createElement('canvas'),
    s = Math.min(1, limit / Math.max(bmp.width, bmp.height))
  c.width = bmp.width * s
  c.height = bmp.height * s
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height)
  bmp.close()
  for (const quality of [0.76, 0.66, 0.54, 0.42, 0.3]) {
    const jpeg = c.toDataURL('image/jpeg', quality)
    if (jpeg.length < 466660) return jpeg
  }
  throw Error('Try a smaller photo.')
}
