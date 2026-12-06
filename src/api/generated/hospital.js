/* --------------------------------------------------------------------------
 * hospital 模块（swagger tag = hospital，3 个接口）
 * 自动生成：来源 swagger.json，请勿手改；业务包装另建 modules 文件。
 * 命名：get/create/update/delete + 资源名，路径含 {id} 统一 ById 后缀。
 * 约定：http 封装负责雪花 ID 字符串化；路径参数统一 encodeURIComponent(String(x))。
 * -------------------------------------------------------------------------- */
import http from '../frontApikit.js'

// GET /hospital/patients · 患者列表（医院权限=全部科室可筛选；科室权限=仅本科室）
export function getHospitalPatients(params = {}) {
  return http.get('/hospital/patients', params)
}

// GET /hospital/patients/{id}/health-detail · 患者健康详情（饮食/运动/体重/血糖血压7天；检查指标30天；其他附件）
export function getHospitalPatientsHealthDetailById(id) {
  return http.get(`/hospital/patients/${encodeURIComponent(String(id))}/health-detail`)
}

// GET /hospital/summary · 患者 tab 统计
export function getHospitalSummary() {
  return http.get('/hospital/summary')
}
