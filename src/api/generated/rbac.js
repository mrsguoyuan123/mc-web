/* --------------------------------------------------------------------------
 * rbac 模块（swagger tag = rbac，13 个接口）
 * 自动生成：来源 swagger.json，请勿手改；业务包装另建 modules 文件。
 * 命名：get/create/update/delete + 资源名，路径含 {id} 统一 ById 后缀。
 * 约定：http 封装负责雪花 ID 字符串化；路径参数统一 encodeURIComponent(String(x))。
 * -------------------------------------------------------------------------- */
import http from '../frontApikit.js'

// GET /permissions/tree · 权限树（分组→权限项）
export function getPermissionsTree() {
  return http.get('/permissions/tree')
}

// GET /roles · 角色分页列表
export function getRoles(params = {}) {
  return http.get('/roles', params)
}

// POST /roles · 新增角色
export function createRoles(data) {
  return http.post('/roles', data)
}

// DELETE /roles/{id} · 删除角色（系统内置/有关联账号拒绝）
export function deleteRolesById(id) {
  return http.delete(`/roles/${encodeURIComponent(String(id))}`)
}

// GET /roles/{id} · 角色详情
export function getRolesById(id) {
  return http.get(`/roles/${encodeURIComponent(String(id))}`)
}

// PUT /roles/{id} · 编辑角色
export function updateRolesById(id, data) {
  return http.put(`/roles/${encodeURIComponent(String(id))}`, data)
}

// GET /roles/{id}/accounts · 角色关联账号
export function getRolesAccountsById(id, params = {}) {
  return http.get(`/roles/${encodeURIComponent(String(id))}/accounts`, params)
}

// POST /roles/{id}/copy · 复制角色
export function copyRolesById(id, data) {
  return http.post(`/roles/${encodeURIComponent(String(id))}/copy`, data)
}

// GET /roles/{id}/data-scope · 角色数据范围
export function getRolesDataScopeById(id) {
  return http.get(`/roles/${encodeURIComponent(String(id))}/data-scope`)
}

// PUT /roles/{id}/data-scope · 保存角色数据范围
export function updateRolesDataScopeById(id, data) {
  return http.put(`/roles/${encodeURIComponent(String(id))}/data-scope`, data)
}

// GET /roles/{id}/permissions · 角色已授权限码
export function getRolesPermissionsById(id) {
  return http.get(`/roles/${encodeURIComponent(String(id))}/permissions`)
}

// PUT /roles/{id}/permissions · 全量保存角色权限
export function updateRolesPermissionsById(id, data) {
  return http.put(`/roles/${encodeURIComponent(String(id))}/permissions`, data)
}

// PUT /roles/{id}/status · 启用/停用角色
export function updateRolesStatusById(id, data) {
  return http.put(`/roles/${encodeURIComponent(String(id))}/status`, data)
}
