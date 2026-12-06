/* --------------------------------------------------------------------------
 * app 模块（swagger tag = app，35 个接口）
 * 自动生成：来源 swagger.json，请勿手改；业务包装另建 modules 文件。
 * 命名：get/create/update/delete + 资源名，路径含 {id} 统一 ById 后缀。
 * 约定：http 封装负责雪花 ID 字符串化；路径参数统一 encodeURIComponent(String(x))。
 * -------------------------------------------------------------------------- */
import http from '../frontApikit.js'

// GET /app/articles · 资讯/健康文章/心理健康内容（C端公开，按科室+术式）
export function getAppArticles(params = {}) {
  return http.get('/app/articles', params)
}

// POST /app/articles · 新增文章（公司管理）
export function createAppArticles(data) {
  return http.post('/app/articles', data)
}

// GET /app/articles/all · 全部文章（公司管理）
export function getAppArticlesAll(params = {}) {
  return http.get('/app/articles/all', params)
}

// DELETE /app/articles/{id} · 删除文章（公司管理）
export function deleteAppArticlesById(id) {
  return http.delete(`/app/articles/${encodeURIComponent(String(id))}`)
}

// PUT /app/articles/{id} · 修改文章（公司管理）
export function updateAppArticlesById(id, data) {
  return http.put(`/app/articles/${encodeURIComponent(String(id))}`, data)
}

// GET /app/banners · Banner（健康知识库精选等，C端公开）
export function getAppBanners(params = {}) {
  return http.get('/app/banners', params)
}

// POST /app/banners · 新增 Banner（公司管理）
export function createAppBanners(data) {
  return http.post('/app/banners', data)
}

// GET /app/banners/all · 全部 Banner（公司管理）
export function getAppBannersAll() {
  return http.get('/app/banners/all')
}

// PUT /app/banners/sort · Banner 排序
export function updateAppBannersSort(data) {
  return http.put('/app/banners/sort', data)
}

// DELETE /app/banners/{id} · 删除 Banner（公司管理）
export function deleteAppBannersById(id) {
  return http.delete(`/app/banners/${encodeURIComponent(String(id))}`)
}

// PUT /app/banners/{id} · 修改 Banner（公司管理）
export function updateAppBannersById(id, data) {
  return http.put(`/app/banners/${encodeURIComponent(String(id))}`, data)
}

// PUT /app/banners/{id}/status · 启停 Banner
export function updateAppBannersStatusById(id, data) {
  return http.put(`/app/banners/${encodeURIComponent(String(id))}/status`, data)
}

// GET /app/informed-consents · 告知书列表（C端公开，生效中）
export function getAppInformedConsents(params = {}) {
  return http.get('/app/informed-consents', params)
}

// POST /app/informed-consents · 新增告知书（公司管理）
export function createAppInformedConsents(data) {
  return http.post('/app/informed-consents', data)
}

// DELETE /app/informed-consents/{id} · 删除告知书（公司管理）
export function deleteAppInformedConsentsById(id) {
  return http.delete(`/app/informed-consents/${encodeURIComponent(String(id))}`)
}

// PUT /app/informed-consents/{id} · 修改告知书（公司管理）
export function updateAppInformedConsentsById(id, data) {
  return http.put(`/app/informed-consents/${encodeURIComponent(String(id))}`, data)
}

// PUT /app/informed-consents/{id}/status · 启用/归档告知书（公司管理）
export function updateAppInformedConsentsStatusById(id, data) {
  return http.put(`/app/informed-consents/${encodeURIComponent(String(id))}/status`, data)
}

// GET /app/login-agreements · 当前登录协议（公开）
export function getAppLoginAgreements() {
  return http.get('/app/login-agreements')
}

// GET /app/login-agreements/all · 登录协议后台列表
export function getAppLoginAgreementsAll() {
  return http.get('/app/login-agreements/all')
}

// PUT /app/login-agreements/{id} · 编辑登录协议并自动升版
export function updateAppLoginAgreementsById(id, data) {
  return http.put(`/app/login-agreements/${encodeURIComponent(String(id))}`, data)
}

// GET /app/login-agreements/{id}/versions · 登录协议版本历史
export function getAppLoginAgreementsVersionsById(id) {
  return http.get(`/app/login-agreements/${encodeURIComponent(String(id))}/versions`)
}

// GET /app/notices · 公告分页
export function getAppNotices(params = {}) {
  return http.get('/app/notices', params)
}

// POST /app/notices · 新增公告
export function createAppNotices(data) {
  return http.post('/app/notices', data)
}

// PUT /app/notices/sort · 公告排序
export function updateAppNoticesSort(data) {
  return http.put('/app/notices/sort', data)
}

// DELETE /app/notices/{id} · 删除公告
export function deleteAppNoticesById(id) {
  return http.delete(`/app/notices/${encodeURIComponent(String(id))}`)
}

// PUT /app/notices/{id} · 编辑公告
export function updateAppNoticesById(id, data) {
  return http.put(`/app/notices/${encodeURIComponent(String(id))}`, data)
}

// PUT /app/notices/{id}/status · 启停公告
export function updateAppNoticesStatusById(id, data) {
  return http.put(`/app/notices/${encodeURIComponent(String(id))}/status`, data)
}

// GET /app/overview · 小程序内容概览
export function getAppOverview() {
  return http.get('/app/overview')
}

// POST /app/templates · 新增模板（公司管理）
export function createAppTemplates(data) {
  return http.post('/app/templates', data)
}

// GET /app/templates/all · 全部回复模板（公司管理）
export function getAppTemplatesAll() {
  return http.get('/app/templates/all')
}

// DELETE /app/templates/{id} · 删除模板（公司管理）
export function deleteAppTemplatesById(id) {
  return http.delete(`/app/templates/${encodeURIComponent(String(id))}`)
}

// PUT /app/templates/{id} · 修改模板（公司管理）
export function updateAppTemplatesById(id, data) {
  return http.put(`/app/templates/${encodeURIComponent(String(id))}`, data)
}

// PUT /app/templates/{id}/status · 启用/停用模板（公司管理）
export function updateAppTemplatesStatusById(id, data) {
  return http.put(`/app/templates/${encodeURIComponent(String(id))}/status`, data)
}

// GET /me/login-agreements/pending · 患者未接受协议
export function getMeLoginAgreementsPending() {
  return http.get('/me/login-agreements/pending')
}

// POST /me/login-agreements/{id}/accept · 患者接受协议版本
export function acceptMeLoginAgreementsById(id, data) {
  return http.post(`/me/login-agreements/${encodeURIComponent(String(id))}/accept`, data)
}
