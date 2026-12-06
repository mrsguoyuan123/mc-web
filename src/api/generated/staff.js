/* --------------------------------------------------------------------------
 * staff 模块（swagger tag = staff，14 个接口）
 * 自动生成：来源 swagger.json，请勿手改；业务包装另建 modules 文件。
 * 命名：get/create/update/delete + 资源名，路径含 {id} 统一 ById 后缀。
 * 约定：http 封装负责雪花 ID 字符串化；路径参数统一 encodeURIComponent(String(x))。
 * -------------------------------------------------------------------------- */
import http from '../frontApikit.js'

// GET /assessment/hospital-dashboard · 医院效能看板（骨架 TODO）
export function getAssessmentHospitalDashboard() {
  return http.get('/assessment/hospital-dashboard')
}

// GET /staff · 员工分页列表（多角色/人员类型）
export function getStaff(params = {}) {
  return http.get('/staff', params)
}

// POST /staff · 新增员工（多角色）
export function createStaff(data) {
  return http.post('/staff', data)
}

// GET /staff/caregiver-areas · 后台可见的陪诊师负责区域列表
export function getStaffCaregiverAreas() {
  return http.get('/staff/caregiver-areas')
}

// GET /staff/performance · 客服绩效（骨架：答复率/响应时间/满意度占位）
export function getStaffPerformance() {
  return http.get('/staff/performance')
}

// GET /staff/schedules · 客服排班查询
export function getStaffSchedules(params = {}) {
  return http.get('/staff/schedules', params)
}

// POST /staff/schedules · 新增排班
export function createStaffSchedules(data) {
  return http.post('/staff/schedules', data)
}

// DELETE /staff/schedules/{id} · 删除排班
export function deleteStaffSchedulesById(id) {
  return http.delete(`/staff/schedules/${encodeURIComponent(String(id))}`)
}

// GET /staff/{id} · 员工详情
export function getStaffById(id) {
  return http.get(`/staff/${encodeURIComponent(String(id))}`)
}

// PUT /staff/{id} · 修改员工（密码需单独重置）
export function updateStaffById(id, data) {
  return http.put(`/staff/${encodeURIComponent(String(id))}`, data)
}

// PUT /staff/{id}/password · 重置密码
export function updateStaffPasswordById(id, data) {
  return http.put(`/staff/${encodeURIComponent(String(id))}/password`, data)
}

// PUT /staff/{id}/roles · 全量替换员工角色
export function updateStaffRolesById(id, data) {
  return http.put(`/staff/${encodeURIComponent(String(id))}/roles`, data)
}

// PUT /staff/{id}/status · 启停账号
export function updateStaffStatusById(id, data) {
  return http.put(`/staff/${encodeURIComponent(String(id))}/status`, data)
}

// GET /staff/{id}/workload · 员工负载
export function getStaffWorkloadById(id) {
  return http.get(`/staff/${encodeURIComponent(String(id))}/workload`)
}
