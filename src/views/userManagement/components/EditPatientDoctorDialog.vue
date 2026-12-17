<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { getDictOptions, updatePatientMatchById } from '../../../api/index.js'

const props = defineProps({
  visible: { type: Boolean, default: false },
  record: { type: Object, default: null }
})

const emit = defineEmits(['close', 'saved'])

const formRef = ref(null)
const submitting = ref(false)
const loading = ref(false)
const doctorList = ref([])

const form = reactive({
  doctorId: ''
})

const rules = {
  doctorId: [{ required: true, message: '请选择主诊医生', trigger: 'change' }]
}

const patientName = computed(() => props.record?.name || props.record?.patientName || '-')

const doctorOptions = computed(() =>
  doctorList.value.map((item) => ({
    ...item,
    id: String(item.id),
    label: [item.name, item.title, item.departmentName || item.department, item.hospitalName || item.hospital]
      .filter(Boolean)
      .join(' / ')
  }))
)

const loadDoctors = async () => {
  loading.value = true
  try {
    const res = await getDictOptions()
    doctorList.value = (res?.doctors || []).filter((item) => item && item.id)
  } catch (error) {
    doctorList.value = []
    ElMessage.error(error?.message || '获取医生列表失败')
  } finally {
    loading.value = false
  }
}

const resetForm = () => {
  const record = props.record || {}
  form.doctorId = record.primaryDoctorId || record.doctorId || record.attendingDoctorId || ''
  form.doctorId = form.doctorId ? String(form.doctorId) : ''
  formRef.value?.clearValidate?.()
}

watch(
  () => props.visible,
  async (visible) => {
    if (!visible) return
    resetForm()
    if (!doctorList.value.length) await loadDoctors()
  }
)

const handleClose = () => emit('close')

const handleSubmit = async () => {
  await formRef.value.validate()
  const patientId = props.record?.id
  if (!patientId) {
    ElMessage.warning('未获取到患者 ID')
    return
  }

  submitting.value = true
  try {
    await updatePatientMatchById(String(patientId), {
      doctorId: String(form.doctorId)
    })
    ElMessage.success('主诊医生修改成功')
    emit('saved')
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <el-dialog
    :model-value="visible"
    title="修改绑定主诊医生"
    width="420px"
    :close-on-click-modal="false"
    @close="handleClose"
  >
    <div class="dialog-subtitle">为{{ patientName }} 选择新的主诊医生</div>
    <el-form ref="formRef" :model="form" :rules="rules" label-position="top">
      <el-form-item label="主诊医生" prop="doctorId">
        <el-select
          v-model="form.doctorId"
          class="full-width"
          filterable
          clearable
          :loading="loading"
          placeholder="请选择主诊医生"
        >
          <el-option
            v-for="item in doctorOptions"
            :key="item.id"
            :label="item.label"
            :value="item.id"
          />
        </el-select>
      </el-form-item>
    </el-form>

    <template #footer>
      <el-button @click="handleClose">取消</el-button>
      <el-button v-can="'doctor:patients'" type="primary" :loading="submitting" @click="handleSubmit">确认修改</el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
.dialog-subtitle {
  margin: -4px 0 16px;
  font-size: 13px;
  color: #6b7280;
}

.full-width {
  width: 100%;
}
</style>
