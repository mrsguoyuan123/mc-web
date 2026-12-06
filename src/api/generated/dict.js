/* --------------------------------------------------------------------------
 * dict 模块（swagger tag = dict，29 个接口）
 * 自动生成：来源 swagger.json，请勿手改；业务包装另建 modules 文件。
 * 命名：get/create/update/delete + 资源名，路径含 {id} 统一 ById 后缀。
 * 约定：http 封装负责雪花 ID 字符串化；路径参数统一 encodeURIComponent(String(x))。
 * -------------------------------------------------------------------------- */
import http from '../frontApikit.js'

// GET /dict/areas · 院区列表
export function getDictAreas(params = {}) {
  return http.get('/dict/areas', params)
}

// POST /dict/areas · 新增院区（公司管理）
export function createDictAreas(data) {
  return http.post('/dict/areas', data)
}

// GET /dict/areas/page · 院区分页
export function getDictAreasPage(params = {}) {
  return http.get('/dict/areas/page', params)
}

// DELETE /dict/areas/{id} · 删除院区（公司管理）
export function deleteDictAreasById(id) {
  return http.delete(`/dict/areas/${encodeURIComponent(String(id))}`)
}

// GET /dict/areas/{id} · 院区详情
export function getDictAreasById(id) {
  return http.get(`/dict/areas/${encodeURIComponent(String(id))}`)
}

// PUT /dict/areas/{id} · 修改院区（公司管理）
export function updateDictAreasById(id, data) {
  return http.put(`/dict/areas/${encodeURIComponent(String(id))}`, data)
}

// GET /dict/departments · 科室列表
export function getDictDepartments(params = {}) {
  return http.get('/dict/departments', params)
}

// POST /dict/departments · 新增科室（公司管理）
export function createDictDepartments(data) {
  return http.post('/dict/departments', data)
}

// GET /dict/departments/page · 科室分页
export function getDictDepartmentsPage(params = {}) {
  return http.get('/dict/departments/page', params)
}

// GET /dict/departments/stats · 科室管理指标统计
export function getDictDepartmentsStats() {
  return http.get('/dict/departments/stats')
}

// DELETE /dict/departments/{id} · 删除科室（公司管理）
export function deleteDictDepartmentsById(id) {
  return http.delete(`/dict/departments/${encodeURIComponent(String(id))}`)
}

// GET /dict/departments/{id} · 科室详情
export function getDictDepartmentsById(id) {
  return http.get(`/dict/departments/${encodeURIComponent(String(id))}`)
}

// PUT /dict/departments/{id} · 修改科室（公司管理）
export function updateDictDepartmentsById(id, data) {
  return http.put(`/dict/departments/${encodeURIComponent(String(id))}`, data)
}

// GET /dict/doctors · 医生库列表（字典，无账号）
export function getDictDoctors(params = {}) {
  return http.get('/dict/doctors', params)
}

// POST /dict/doctors · 新增医生（公司管理）
export function createDictDoctors(data) {
  return http.post('/dict/doctors', data)
}

// DELETE /dict/doctors/{id} · 删除医生（公司管理）
export function deleteDictDoctorsById(id) {
  return http.delete(`/dict/doctors/${encodeURIComponent(String(id))}`)
}

// PUT /dict/doctors/{id} · 修改医生（公司管理）
export function updateDictDoctorsById(id, data) {
  return http.put(`/dict/doctors/${encodeURIComponent(String(id))}`, data)
}

// GET /dict/hospitals · 医院字典分页列表
export function getDictHospitals(params = {}) {
  return http.get('/dict/hospitals', params)
}

// POST /dict/hospitals · 新增医院（公司管理）
export function createDictHospitals(data) {
  return http.post('/dict/hospitals', data)
}

// GET /dict/hospitals/stats · 医院管理指标统计
export function getDictHospitalsStats() {
  return http.get('/dict/hospitals/stats')
}

// DELETE /dict/hospitals/{id} · 删除医院（公司管理）
export function deleteDictHospitalsById(id) {
  return http.delete(`/dict/hospitals/${encodeURIComponent(String(id))}`)
}

// GET /dict/hospitals/{id} · 医院详情
export function getDictHospitalsById(id) {
  return http.get(`/dict/hospitals/${encodeURIComponent(String(id))}`)
}

// PUT /dict/hospitals/{id} · 修改医院（公司管理）
export function updateDictHospitalsById(id, data) {
  return http.put(`/dict/hospitals/${encodeURIComponent(String(id))}`, data)
}

// GET /dict/options · 级联下拉包（医院/院区/科室/医生/标签一次性拉取）
export function getDictOptions() {
  return http.get('/dict/options')
}

// GET /dict/overview · 机构概览
export function getDictOverview() {
  return http.get('/dict/overview')
}

// GET /dict/tags · 患者标签列表（动态枚举）
export function getDictTags() {
  return http.get('/dict/tags')
}

// POST /dict/tags · 新增标签（公司管理）
export function createDictTags(data) {
  return http.post('/dict/tags', data)
}

// DELETE /dict/tags/{id} · 删除标签（公司管理）
export function deleteDictTagsById(id) {
  return http.delete(`/dict/tags/${encodeURIComponent(String(id))}`)
}

// PUT /dict/tags/{id} · 修改标签（公司管理）
export function updateDictTagsById(id, data) {
  return http.put(`/dict/tags/${encodeURIComponent(String(id))}`, data)
}
