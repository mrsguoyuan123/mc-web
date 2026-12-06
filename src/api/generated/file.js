/* --------------------------------------------------------------------------
 * file 模块（swagger tag = file，3 个接口）
 * 自动生成：来源 swagger.json，请勿手改；业务包装另建 modules 文件。
 * 命名：get/create/update/delete + 资源名，路径含 {id} 统一 ById 后缀。
 * 约定：http 封装负责雪花 ID 字符串化；路径参数统一 encodeURIComponent(String(x))。
 * -------------------------------------------------------------------------- */
import http from '../frontApikit.js'

// POST /files/upload · 上传文件（图片/文档，≤20MB）→本地存储（需登录；COS 实现 TODO） [multipart/form-data，data 传 FormData]
export function uploadFiles(data) {
  return http.post('/files/upload', data)
}

// POST /files/uploads · 批量上传（其他指标5附件等；需登录） [multipart/form-data，data 传 FormData]
export function createFilesUploads(data) {
  return http.post('/files/uploads', data)
}

// GET /files/{dir}/{filename} · 本地存储读取（开发用；匿名可访问）
export function getFilesBydirByfilenameById(dir, filename) {
  return http.get(`/files/${encodeURIComponent(String(dir))}/${encodeURIComponent(String(filename))}`)
}
