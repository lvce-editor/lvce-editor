import * as MimeType from '../MimeType/MimeType.ts'

export const getMimeType = (fileExtension: string): string => {
  switch (fileExtension) {
    case '':
    case '.cpp':
    case '.csv':
    case '.dart':
    case '.env':
    case '.ex':
    case '.java':
    case '.jl':
    case '.kt':
    case '.md':
    case '.pl':
    case '.py':
    case '.txt':
      return MimeType.TextPlain
    case '.avif':
      return MimeType.ImageAvif
    case '.css':
      return MimeType.TextCss
    case '.html':
      return MimeType.TextHtml
    case '.ico':
      return MimeType.ImageXIcon
    case '.jpeg':
      return MimeType.ImageJpg
    case '.js':
    case '.mjs':
    case '.ts':
      return MimeType.TextJavaScript
    case '.json':
    case '.map':
      return MimeType.ApplicationJson
    case '.mp3':
      return MimeType.AudioMpeg
    case '.png':
      return MimeType.ImagePng
    case '.svg':
      return MimeType.ImageSvgXml
    case '.ttf':
      return MimeType.FontTtf
    case '.wasm':
      return MimeType.ApplicationWasm
    case '.webm':
      return MimeType.VideoWebm
    case '.woff':
      return MimeType.FontWoff
    case '.woff2':
      return MimeType.FontWoff2
    default:
      return MimeType.ApplicationOctetStream
  }
}
