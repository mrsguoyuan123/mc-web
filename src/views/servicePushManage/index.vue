<template>
  <div class="consult-page" v-loading="pageLoading">
    <!-- 页头 -->
    <header class="page-header">
      <div class="header-text">
        <h2>专业咨询管理</h2>
        <p>客服发起一次性专业留言，由医生在小程序查看并回复</p>
      </div>
      <div class="header-actions">
        <el-button type="primary" plain :icon="Monitor" @click="openMiniPreview()">医生小程序端</el-button>
        <!-- <el-badge :value="totalUnread" :hidden="totalUnread === 0" :max="99" class="bell-badge">
          <el-button circle :icon="Bell" />
        </el-badge> -->
      </div>
    </header>

    <!-- 统计卡片 -->
    <section class="stat-grid">
      <div class="stat-card">
        <span class="stat-label">全部留言</span>
        <strong class="stat-num gray">{{ globalStats.total }}</strong>
        <small>全部专业留言记录</small>
      </div>
      <div class="stat-card">
        <span class="stat-label">待医生回复</span>
        <strong class="stat-num red">{{ globalStats.pending }}</strong>
        <small>等待医生查看或回复</small>
      </div>
      <div class="stat-card">
        <span class="stat-label">医生已回复</span>
        <strong class="stat-num blue">{{ globalStats.replied }}</strong>
        <small>医生已在小程序回复</small>
      </div>
      <div class="stat-card">
        <span class="stat-label">已解决·已关闭</span>
        <strong class="stat-num green">{{ globalStats.closed }}</strong>
        <small>已解决与已关闭留言</small>
      </div>
    </section>


    <div class="consult-layout">
      <!-- 左侧：选择用户 -->
      <aside class="patient-panel">
        <div class="panel-head">
          <div class="panel-title-row">
            <h3>选择用户</h3>
            <el-badge v-if="totalUnread > 0" :value="`${totalUnread}条新回复`" type="danger" class="unread-pill" />
          </div>
          <p>选择需要发起专业留言的用户</p>
        </div>
        <div class="search-box">
          <el-icon>
            <Search />
          </el-icon>
          <input v-model.trim="patientKeyword" type="text" placeholder="搜索姓名 / 编号" />
        </div>
        <div v-loading="patientLoading" class="patient-scroll">
          <button v-for="item in filteredPatientCards" :key="item.patientId" type="button" class="patient-card"
            :class="{ selected: String(selectedPatientId) === String(item.patientId) }" @click="selectPatient(item)">
            <el-avatar :size="40" class="patient-avatar" :src="patientAvatarUrl(item)"
              :style="{ background: avatarColor(item.patientName) }" :alt="item.patientName || '患者头像'">
              {{ (item.patientName || '?').slice(0, 1) }}
            </el-avatar>
            <div class="patient-main">
              <div class="patient-title-row">
                <span class="patient-name">{{ item.patientName || MISSING_TEXT }}</span>
                <!-- <el-tag :type="HEALTH_STATUS_TAG[item.healthStatus] || 'info'" size="small" effect="light">
                  {{ HEALTH_STATUS_TEXT[item.healthStatus] || item.healthStatus || MISSING_TEXT }}
                </el-tag> -->
                <el-tag :type="CONSULT_STATUS_TAG[item.doctorReplyStatus] || 'info'" size="small" effect="light">
                  {{ CONSULT_STATUS_TEXT[item.doctorReplyStatus] || item.doctorReplyStatus || MISSING_TEXT }}
                </el-tag>
                <span v-if="item.unreadReplies > 0" class="red-dot-tag">有新回复</span>
                <!-- <span v-else-if="item.replyCount > 0" class="blue-tag">医生已回复</span>  -->
              </div>
              <div class="patient-meta">
                <div>{{ item.patientId }}</div>
                <div>{{ item.gender }}</div>
                <div v-if="item.age">{{ item.age }}岁</div>
              </div>
              <div class="patient-disease">{{ item.disease }}</div>
              <div v-if="item.healthManagementDoctorCount" class="patient-foot">绑定医生{{ item.healthManagementDoctorCount   || 0 }}名</div>
            </div>
          </button>
          <el-empty v-if="!patientLoading && filteredPatientCards.length === 0" description="暂无匹配用户" :image-size="70" />
        </div>
      </aside>

      <!-- 右侧主面板 -->
      <main v-if="selectedPatient" class="main-panel"> <!-- 列表/表单视图 -->
        <section v-if="!detailData" class="content-card">
          <div class="tab-switch">
            <button type="button" class="tab-btn" :class="{ active: activeTab === 'create' }"
              v-can="'consult:create'" @click="activeTab = 'create'">
              <el-icon>
                <EditPen />
              </el-icon>发起留言
            </button>
            <button type="button" class="tab-btn" :class="{ active: activeTab === 'record' }"
              @click="activeTab = 'record'">
              <el-icon>
                <ChatDotRound />
              </el-icon>留言记录
              <span v-if="totalUnread > 0" class="tab-dot" />
            </button>
          </div>

          <!-- 发起留言 -->
          <div v-if="activeTab === 'create'" v-loading="submitting" class="tab-body">
            <!-- 发起留言 tab 内的患者信息卡片，替换原来 patient-info-card 整块 -->
            <div class="patient-info-card">
              <div class="patient-header">
                <div class="patient-avatar" :style="{ background: avatarColor(selectedPatient?.patientName) }">
                  {{ (selectedPatient?.patientName || '?').slice(0, 1) }}
                </div>
                <div class="patient-base">
                  <div class="name-id flex-start">
                    <span class="name">{{ displayText(selectedPatient?.patientName) }} </span>
                    <span class="font-info">{{ selectedPatient?.patientId }}</span>
                  </div>
                  <div class="meta flex-start">
                    <div> {{ patientMeta(selectedPatient) }}</div>
                    <div> {{ displayText(maskPhone(selectedPatient?.phone)) }}</div>
                  </div>
                </div>
              </div>
              <div class="row-item">
                <div class="label">疾病：</div>
                <div class="value">{{ displayText(selectedPatient?.disease) }}</div>
              </div>
              <div class="row-item">
                <div class="label">手术类型：</div>
                <div class="value">{{ displayText(selectedPatient?.surgeryType) }}</div>
              </div>
              <div class="row-item">
                <div class="label">主要症状：</div>
                <div class="value">{{ displayText(selectedPatientConsultSummary.symptoms) }}</div>
              </div>
            </div>


            <div class="history-summary-card">
              <div class="summary-title">
                <el-icon>
                  <Document />
                </el-icon>
                历史沟通摘要
              </div>
              <div class="summary-text">
                {{ displayText(selectedPatientConsultSummary.recentCommunicationSummary) }}
              </div>
            </div>
            <div class="history-summary-card">
              <div class="summary-title">
                <el-icon>
                  <Document />
                </el-icon>
                关联用户情况
              </div>
              <div class="summary-text">
                <div class="row-item">
                  <div class="label">疾病：</div>
                  <div class="value">{{ displayText(selectedPatient?.disease) }}</div>
                </div>
                <div class="row-item">
                  <div class="label">手术类型：</div>
                  <div class="value">{{ displayText(selectedPatient?.surgeryType) }}</div>
                </div>
                <div class="row-item">
                  <div class="label">主要症状：</div>
                  <div class="value">{{ displayText(selectedPatientConsultSummary.symptoms) }}</div>
                </div>
                <div class="row-item">
                  <div class="label">最近沟通摘要：</div>
                  <div class="value">{{ displayText(selectedPatientConsultSummary.recentCommunicationSummary) }}</div>
                </div>
              </div>
            </div>


            <el-form label-position="top" class="consult-form">
              <!-- <el-form-item label="留言用户" required>
                <el-input :model-value="selectedPatientLabel" disabled placeholder="请先在左侧选择用户" />
              </el-form-item> -->
              <el-form-item label="主题" required>
                <el-input v-model="form.subject" maxlength="80" show-word-limit placeholder="请输入咨询主题，例如：术后疼痛如何处理" />
              </el-form-item>
              <el-form-item label="留言正文" required>
                <el-input v-model="form.content" type="textarea" :rows="4" maxlength="1000" show-word-limit
                  placeholder="请描述用户需要医生解答的问题" />
              </el-form-item>
              <div class="form-grid-2">
                <el-form-item label="患者背景">
                  <el-input v-model="form.patientContext" type="textarea" :rows="3" maxlength="500"
                    placeholder="疾病、手术、近期症状等背景信息" />
                </el-form-item>
                <el-form-item label="客服内部备注">
                  <el-input v-model="form.note" type="textarea" :rows="3" maxlength="500" placeholder="仅客服可见，不会发送给用户" />
                </el-form-item>
              </div>
              <div class="form-grid-2">
                <el-form-item label="紧急度">
                  <el-select v-model="form.urgency" style="width: 100%">
                    <el-option v-for="opt in URGENCY_OPTIONS" :key="opt.value" :label="opt.label" :value="opt.value" />
                  </el-select>
                </el-form-item>
                <el-form-item label="期望回复时间">
                  <el-date-picker v-model="form.expectedReplyAt" type="datetime" placeholder="选择期望回复时间"
                    format="YYYY-MM-DD HH:mm" value-format="YYYY-MM-DDTHH:mm:ss" style="width: 100%" />
                </el-form-item>
              </div>
              <el-form-item label="推送医生">
                <el-select v-model="form.doctorIds" multiple collapse-tags collapse-tags-tooltip filterable
                  placeholder="选择接收留言的医生（可多选）" style="width: 100%">
                  <el-option v-for="doc in doctorOptions" :key="doc.id" :label="doctorOptionLabel(doc)"
                    :value="String(doc.id)" />
                </el-select>
              </el-form-item>
              <el-form-item label="附件">
                <div class="upload-row">
                  <el-upload :show-file-list="false" :http-request="handleFormUpload" :accept="UPLOAD_ACCEPT" multiple>
                    <el-button :icon="Upload" :loading="formUploading">上传附件</el-button>
                  </el-upload>
                  <span class="upload-hint">支持图片 / PDF / Word / Excel，单个文件不超过 20MB</span>
                </div>
                <div v-if="form.attachments.length" class="chip-list">
                  <div v-for="(url, index) in form.attachments" :key="url + index" class="file-chip">
                    <el-icon v-if="isImageFile(fileNameFromUrl(url))">
                      <Picture />
                    </el-icon>
                    <el-icon v-else>
                      <Document />
                    </el-icon>
                    <span class="chip-name" @click="openFile(url)">{{ fileNameFromUrl(url) }}</span>
                    <el-icon class="chip-remove" @click="removeFormAttachment(index)">
                      <Close />
                    </el-icon>
                  </div>
                </div>
              </el-form-item>
              <div class="form-footer">
                <el-button @click="resetForm">清空重填</el-button>
                <el-button v-can="'consult:create'" type="primary" :icon="Promotion" :loading="submitting"
                  @click="submitConsultation">提交留言</el-button>
              </div>
            </el-form>
          </div>
          <!-- 留言记录 -->

          <div v-else v-loading="recordLoading" class="tab-body">
            <section class="stat-grid-item">
              <div class="stat-card">
                <span class="stat-label">待回复</span>
                <strong class="stat-num red">{{ patientStats.pending }}</strong>
              </div>
              <div class="stat-card">
                <span class="stat-label">已回复</span>
                <strong class="stat-num blue">{{ patientStats.replied }}</strong>
              </div>
              <div class="stat-card">
                <span class="stat-label">已关闭</span>
                <strong class="stat-num green">{{ patientStats.closed }}</strong>
              </div>
            </section>

            <div v-if="recordList.length" class="record-list">
              <div v-for="row in recordList" :key="row.consultation.id" class="record-card"
                @click="openDetail(row.consultation.id)">
                <div class="record-top">
                  <div class="record-title-line">
                    <strong class="record-subject">{{ row.consultation.subject || MISSING_TEXT }}</strong>
                    <el-tag :type="URGENCY_TAG[row.consultation.urgency] || 'info'" size="small" effect="light">
                      {{ URGENCY_TEXT[row.consultation.urgency] || '普通' }}
                    </el-tag>
                    <el-tag :type="CONSULT_STATUS_TAG[row.consultation.status] || 'info'" size="small" effect="light">
                      {{ CONSULT_STATUS_TEXT[row.consultation.status] || row.consultation.status || MISSING_TEXT }}
                    </el-tag>
                    <span v-if="row.unreadReplies > 0" class="red-dot-tag">有新回复</span>
                  </div>
                  <span class="record-time">{{ formatTime(row.consultation.sentAt || row.consultation.createTime)
                    }}</span>
                </div>
                <p class="record-content">{{ row.consultation.content }}</p>
                <div class="record-meta">
                  <span>{{ row.patientName || MISSING_TEXT }}</span>
                  <span class="meta-dot">·</span>
                  <span>{{ row.patientId }}</span>
                  <span class="meta-dot">·</span>
                  <span>绑定医生 {{ row.doctorCount || 0 }} 位</span>
                  <span class="meta-dot">·</span>
                  <span>已回复 {{ row.replyCount || 0 }} 条</span>
                  <span class="meta-dot">·</span>
                  <span>发送 {{ row.sentAt || '-' }} </span>
                  <span class="meta-dot">·</span>
                  <span>最近回复 {{ row.latestReplyAt || '-' }} </span>
                </div>
              </div>
            </div>
            <el-empty v-else-if="!recordLoading" description="暂无留言记录" :image-size="90" />
            <div v-if="recordTotal > 0" class="pager">
              <el-pagination small background layout="total, prev, pager, next" :total="recordTotal"
                :current-page="recordPage" :page-size="recordPageSize" @current-change="onRecordPageChange" />
            </div>
          </div>
        </section>
        <!-- 详情视图 -->
        <section v-else v-loading="detailLoading" class="detail-wrap">
          <template v-if="detailData">
            <button type="button" class="back-link" @click="backToList">
              <el-icon>
                <ArrowLeft />
              </el-icon>返回留言记录
            </button>

            <div class="detail-head content-card">
              <div class="detail-title-line">
                <h3>{{ detailData.consultation.subject || MISSING_TEXT }}</h3>
                <el-tag :type="URGENCY_TAG[detailData.consultation.urgency] || 'info'" size="small" effect="light">
                  {{ URGENCY_TEXT[detailData.consultation.urgency] || '普通' }}
                </el-tag>
                <el-tag :type="CONSULT_STATUS_TAG[detailData.consultation.status] || 'info'" size="small"
                  effect="light">
                  {{ CONSULT_STATUS_TEXT[detailData.consultation.status] || detailData.consultation.status ||
                    MISSING_TEXT }}
                </el-tag>
              </div>
              <div class="detail-meta">
                <span>{{ detailData.patient?.name || MISSING_TEXT }}</span>
                <span class="meta-dot">·</span>

                <span>{{ detailData.patient.id }}</span>
                <span class="meta-dot">·</span>
                <span>留言时间 {{ formatTime(detailData.consultation.sentAt || detailData.consultation.createTime) }}</span>
              </div>
              <div class="detail-actions">
                <el-button :icon="User" @click="profileVisible = true">查看完整用户资料</el-button>
                <el-button v-can="'consult:create'" type="primary" plain :icon="Plus" @click="openFollowUp">再次留言</el-button>
                <el-button v-can="'consult:close'" type="danger" plain :icon="CircleClose"
                  @click="confirmClose(detailData.consultation.id)">关闭留言</el-button>
              </div>
            </div>

            <!-- 留言内容 -->
            <div class="content-card detail-section">
              <h4 class="section-title">留言内容</h4>
              <p class="content-text">{{ detailData.consultation.content }}</p>
              <div class="context-box">
                <div class="context-label">关联用户情况</div>
                <p>{{ composePatientContext(detailData.patient) }}</p>
              </div>
              <div v-if="!isMissing(detailData.consultation.note)" class="note-line">
                <span class="context-label">客服补充说明：</span>{{ detailData.consultation.note }}
              </div>
              <div class="detail-grid-2">
                <div class="grid-item">
                  <span class="grid-label">期望回复时间</span>
                  <span>{{ formatTime(detailData.consultation.expectedReplyAt) || '—' }}</span>
                </div>
                <div class="grid-item">
                  <span class="grid-label">关联原留言</span>
                  <span>{{ detailData?.consultation.subject || '—' }}</span>
                </div>
              </div>
              <div v-if="detailAttachments.length" class="attach-block">
                <div class="context-label">相关附件</div>
                <div class="chip-list">
                  <template v-for="(file, index) in detailAttachments" :key="file.fileUrl + index">
                    <el-image v-if="isImageFile(file.fileName)" :src="resolveFileUrl(file.fileUrl)"
                      :preview-src-list="detailImageUrls" preview-teleported fit="cover" class="attach-thumb" />
                    <div v-else class="file-chip" @click="openFile(file.fileUrl)">
                      <el-icon>
                        <Document />
                      </el-icon>
                      <span class="chip-name">{{ file.fileName }}</span>
                    </div>
                  </template>
                </div>
              </div>
            </div>
            <!-- 推送医生 -->
            <div class="content-card detail-section">
              <h4 class="section-title">推送医生</h4>
              <p class="section-subtitle">本次留言为一次性推送，医生分别在小程序查看和回复</p>
              <div class="doctor-grid">
                <div v-for="bind in detailData.doctors" :key="bind.id" class="doctor-card">
                  <el-avatar :size="35" :src="resolveAvatar(bind.doctorId)">{{ doctorName(bind.doctorId).slice(0, 1)
                    }}</el-avatar>
                  <div class="doctor-info">
                    <div class="doctor-name-line">
                      <strong>{{ doctorName(bind.doctorId) }}</strong>
                      <el-tag :type="PRIORITY_TAG[bind.priority] || 'info'" size="small" effect="plain">
                        {{ PRIORITY_TEXT[bind.priority] || '普通优先级' }}
                      </el-tag>
                    </div>
                    <div class="flex-between">
                      <div class="doctor-sub">
                        {{ doctorTitleDept(bind.doctorId) }}
                      </div>
                      <el-tag :type="doctorViewStatus(bind.viewedAt, repliedDoctorIds.has(String(bind.doctorId))).tag"
                        size="small" effect="light">
                        {{ doctorViewStatus(bind.viewedAt, repliedDoctorIds.has(String(bind.doctorId))).text }}
                      </el-tag>
                    </div>
                  </div>
                </div>
                <el-empty v-if="!detailData.doctors.length" description="暂无推送医生" :image-size="70" />
              </div>
            </div>

            <!-- 医生回复 -->
            <div class="content-card detail-section">
              <div class="section-head-row">
                <div>
                  <h4 class="section-title">医生回复</h4>
                  <p class="section-subtitle">来自医生小程序的专业回复，按回复时间倒序排列</p>
                </div>
                <el-button type="primary" plain :icon="Monitor"
                  @click="openMiniPreview(detailData.consultation.id)">医生小程序预览</el-button>
              </div>
              <div v-if="sortedReplies.length" class="reply-list">
                <div v-for="reply in sortedReplies" :key="reply.id" class="reply-card">
                  <div class="reply-head">
                    <el-avatar :size="40" :src="resolveAvatar(reply.doctorId)">{{ doctorName(reply.doctorId).slice(0, 1)
                      }}</el-avatar>
                    <div class="reply-head-info">
                      <div class="reply-name-line">
                        <strong>{{ doctorName(reply.doctorId) }}</strong>
                        <el-tag v-if="reply.supplemental" type="warning" size="small" effect="light">补充回复</el-tag>
                        <el-tag :type="reply.unread ? 'danger' : 'success'" size="small" effect="plain">
                          {{ reply.unread ? '未读' : '已读' }}
                        </el-tag>
                      </div>
                      <div class="doctor-sub">
                        {{ doctorTitleDept(reply.doctorId) }} · {{ formatTime(reply.createTime, true) }}
                      </div>
                    </div>
                  </div>
                  <p class="content-text">{{ reply.content }}</p>
                  <div v-if="parseAttachmentList(reply.attachmentJson).length" class="chip-list">
                    <template v-for="(file, index) in parseAttachmentList(reply.attachmentJson)"
                      :key="file.fileUrl + index">
                      <el-image v-if="isImageFile(file.fileName)" :src="resolveFileUrl(file.fileUrl)"
                        :preview-src-list="replyImageUrls(reply.attachmentJson)" preview-teleported fit="cover"
                        class="attach-thumb" />
                      <div v-else class="file-chip" @click="openFile(file.fileUrl)">
                        <el-icon>
                          <Document />
                        </el-icon>
                        <span class="chip-name">{{ file.fileName }}</span>
                      </div>
                    </template>
                  </div>
                  <div class="reply-footer">
                    <el-button :icon="CopyDocument" @click="copyReply(reply)">复制回复</el-button>
                    <el-button v-can="'consult:forward'" type="primary" plain :icon="Promotion" @click="forwardReply(reply)">发送给用户</el-button>
                  </div>
                </div>
              </div>
              <el-empty v-else description="暂无医生回复" :image-size="80" />
            </div>
            <!-- 客服处理结果 -->
            <div class="content-card detail-section">
              <h4 class="section-title">客服处理结果</h4>
              <p class="section-subtitle">内部备注仅客服可见，不会发送给用户</p>
              <el-input v-model="internalNote" type="textarea" :rows="3" maxlength="500" show-word-limit
                placeholder="请输入客服内部处理备注" />
              <div class="resolve-footer">
                <el-button v-can="'consult:internal-note'" :icon="Document" @click="saveInternalNote">保存内部备注</el-button>
                <el-button v-can="'consult:resolve'" type="success" plain :icon="CircleCheck"
                  @click="confirmResolve(detailData.consultation.id)">标记已解决</el-button>
                <el-button v-can="'consult:close'" type="danger" plain :icon="CircleClose"
                  @click="confirmClose(detailData.consultation.id)">关闭留言</el-button>
              </div>
            </div>
          </template>
          <el-empty v-else-if="!detailLoading" description="留言不存在或已被删除" :image-size="100" />
        </section>
      </main>
      <el-empty v-else description="暂无留言" :image-size="90" />
    </div>

    <!-- 用户完整资料弹窗 -->
    <el-dialog v-model="profileVisible" title="" width="720px" popper-class="consult-profile-dialog" append-to-body>
      <template v-if="detailData">
        <div class="dialog-title">用户完整资料 · {{ detailData.patient?.name || MISSING_TEXT }}</div>
        <p class="dialog-desc">客服留言关联用户的基础健康信息，敏感字段仅用于本次专业咨询。</p>
        <div class="profile-grid">
          <div class="profile-item"><span class="profile-label">姓名</span><strong>{{
            displayText(detailData.patient?.name) }}</strong></div>
          <div class="profile-item"><span class="profile-label">性别 / 年龄</span><strong>{{
            displayText(patientMeta(detailData.patient)) }}</strong></div>
          <div class="profile-item"><span class="profile-label">联系电话</span><strong>{{
            displayText(maskPhone(detailData.patient?.phone)) }}</strong></div>
          <div class="profile-item"><span class="profile-label">用户编号</span><strong>
              {{ detailData.patient.id }}</strong></div>
          <div class="profile-item profile-span-2"><span class="profile-label">疾病</span><strong>{{
            displayText(patientDisease(detailData.patient)) }}</strong></div>
          <div class="profile-item profile-span-2"><span class="profile-label">手术情况</span><strong>{{
            displayText(patientSurgery(detailData.patient)) }}</strong></div>
          <div class="profile-item profile-span-2"><span class="profile-label">当前症状摘要</span><strong>{{
            detailData.currentSymptomsSummary || '-' }}</strong></div>
          <div class="profile-item profile-span-2"><span class="profile-label">健康管理摘要</span><strong>{{
            detailData.healthManagementSummary || '-' }}</strong></div>
        </div>
        <div class="profile-doctor-head">健康管理医生</div>
        <div class="profile-doctor-list">
          <div v-for="bind in detailData.doctors" :key="bind.id" class="profile-doctor-card">
            <el-avatar :size="36" :src="resolveAvatar(bind.doctorId)">{{ doctorName(bind.doctorId).slice(0, 1)
              }}</el-avatar>
            <div>
              <strong>{{ doctorName(bind.doctorId) }}</strong>
              <p>{{ doctorTitleDept(bind.doctorId) }}</p>
            </div>
          </div>
          <el-empty v-if="!detailData.doctors.length" description="暂无绑定医生" :image-size="60" />
        </div>
      </template>
      <template #footer>
        <el-button @click="profileVisible = false">关闭</el-button>
      </template>
    </el-dialog>
    <!-- 再次留言弹窗 -->
    <el-dialog v-model="followUpVisible" title="再次留言" width="600px" append-to-body>
      <el-form label-position="top">
        <el-form-item label="留言用户" required>
          <el-input :model-value="selectedPatientLabel" disabled />
        </el-form-item>
        <el-form-item label="主题" required>
          <el-input v-model="followUpForm.subject" maxlength="80" show-word-limit placeholder="请输入追问主题" />
        </el-form-item>
        <el-form-item label="留言正文" required>
          <el-input v-model="followUpForm.content" type="textarea" :rows="4" maxlength="1000" show-word-limit
            placeholder="请输入需要继续咨询的问题" />
        </el-form-item>
        <el-form-item label="患者背景">
          <el-input v-model="followUpForm.patientContext" type="textarea" :rows="2" maxlength="500"
            placeholder="补充的患者背景信息" />
        </el-form-item>
        <div class="form-grid-2">
          <el-form-item label="紧急度">
            <el-select v-model="followUpForm.urgency" style="width: 100%">
              <el-option v-for="opt in URGENCY_OPTIONS" :key="opt.value" :label="opt.label" :value="opt.value" />
            </el-select>
          </el-form-item>
          <el-form-item label="期望回复时间">
            <el-date-picker v-model="followUpForm.expectedReplyAt" type="datetime" placeholder="选择期望回复时间"
              format="YYYY-MM-DD HH:mm" value-format="YYYY-MM-DDTHH:mm:ss" style="width: 100%" />
          </el-form-item>
        </div>
        <el-form-item label="推送医生">
          <el-select v-model="followUpForm.doctorIds" multiple collapse-tags collapse-tags-tooltip filterable
            placeholder="选择接收留言的医生（可多选）" style="width: 100%">
            <el-option v-for="doc in doctorOptions" :key="doc.id" :label="doctorOptionLabel(doc)"
              :value="String(doc.id)" />
          </el-select>
        </el-form-item>
        <el-form-item label="附件">
          <el-upload :show-file-list="false" :http-request="handleFollowUpUpload" :accept="UPLOAD_ACCEPT" multiple>
            <el-button :icon="Upload" :loading="followUpUploading">上传附件</el-button>
          </el-upload>
          <div v-if="followUpForm.attachments.length" class="chip-list">
            <div v-for="(url, index) in followUpForm.attachments" :key="url + index" class="file-chip">
              <el-icon v-if="isImageFile(fileNameFromUrl(url))">
                <Picture />
              </el-icon>
              <el-icon v-else>
                <Document />
              </el-icon>
              <span class="chip-name" @click="openFile(url)">{{ fileNameFromUrl(url) }}</span>
              <el-icon class="chip-remove" @click="followUpForm.attachments.splice(index, 1)">
                <Close />
              </el-icon>
            </div>
          </div>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="followUpVisible = false">取消</el-button>
        <el-button v-can="'consult:create'" type="primary" :loading="submitting" @click="submitFollowUp">提交再次留言</el-button>
      </template>
    </el-dialog>
    <!-- 医生小程序端回复弹窗（可真实提交回复） -->
    <el-dialog v-model="miniVisible" title="" width="420px" append-to-body class="mini-dialog">
      <div class="phone-frame">
        <div class="phone-nav">
          <el-icon>
            <ArrowLeft />
          </el-icon>
          <span>医生小程序 · 专业留言</span>
          <el-icon>
            <More />
          </el-icon>
        </div>
        <div class="phone-body">
          <div v-if="!miniDetail" class="mini-empty">
            <el-empty description="暂无可预览的留言，请先在留言记录中打开一条留言" :image-size="80" />
          </div>
          <template v-else>

            <!-- <div class="mini-patient">
              <strong>{{ miniDetail.patient?.name || MISSING_TEXT }}</strong>
              <span>{{ miniDetail.patient.id }} · {{
                patientMeta(miniDetail.patient) || '—' }}</span>
            </div> -->
            <div class="mini-msg-card">
              <div class="flex-start">
                <div class="mini-msg-subject">{{ miniDetail.consultation.subject || MISSING_TEXT }}</div>
                <div class="mini-tags">
                  <el-tag size="small" :type="URGENCY_TAG[miniDetail.consultation.urgency] || 'info'" effect="light">
                    {{ URGENCY_TEXT[miniDetail.consultation.urgency] || '普通' }}
                  </el-tag>
                  <el-tag size="small" :type="CONSULT_STATUS_TAG[miniDetail.consultation.status] || 'info'"
                    effect="light">
                    {{ CONSULT_STATUS_TEXT[miniDetail.consultation.status] || miniDetail.consultation.status ||
                      MISSING_TEXT
                    }}
                  </el-tag>
                </div>

              </div>
              <p class="mini-msg-content">{{ miniDetail.consultation.content }}</p>
              <div v-if="!isMissing(miniDetail.consultation.note)" class="mini-msg-note">
                <span>客服补充：</span>{{ miniDetail.consultation.note }}
              </div>
              <div class="mini-msg-time">留言时间：{{ formatTime(miniDetail.consultation.sentAt ||
                miniDetail.consultation.createTime) }}</div>
            </div>
            <div class="mini-msg-card">
              <h3>用户基本信息</h3>
              <dl class="info-list">
                <div class="info-row">
                  <div>姓名</div>
                  <div>{{ miniDetail?.patient.name }}</div>
                </div>
                <div class="info-row">
                  <div>性别/年龄</div>
                  <div>{{ miniDetail?.patient.gender }}/{{ miniDetail?.patient.age }}</div>
                </div>

                <div class="info-row info-row-full">
                  <div>疾病</div>
                  <div>{{ miniDetail?.patient.diseaseIntro }}</div>
                </div>
              </dl>
            </div>
            <div class="mini-suggest">
              <div class="mini-suggest-label">快捷建议</div>
              <div class="mini-suggest-tags">
                <button v-for="tip in QUICK_REPLY_TIPS" :key="tip" type="button" class="mini-tip-btn"
                  @click="appendQuickTip(tip)">{{ tip }}</button>
              </div>
            </div>

            <el-input v-model="miniReply.content" type="textarea" :rows="4" maxlength="1000" show-word-limit
              placeholder="请输入医生回复内容" class="mini-reply-input" />

            <div class="mini-attach-row">
              <el-upload :show-file-list="false" :http-request="handleMiniUpload" :accept="UPLOAD_ACCEPT" multiple>
                <el-button size="small" :icon="Upload" :loading="miniUploading">附件</el-button>
              </el-upload>
              <div v-if="miniReply.attachments.length" class="chip-list mini-chip-list">
                <div v-for="(url, index) in miniReply.attachments" :key="url + index" class="file-chip mini-chip">
                  <el-icon v-if="isImageFile(fileNameFromUrl(url))">
                    <Picture />
                  </el-icon>
                  <el-icon v-else>
                    <Document />
                  </el-icon>
                  <span class="chip-name" @click="openFile(url)">{{ fileNameFromUrl(url) }}</span>
                  <el-icon class="chip-remove" @click="miniReply.attachments.splice(index, 1)">
                    <Close />
                  </el-icon>
                </div>
              </div>
            </div>

            <div class="mini-switch-row">
              <span>补充回复</span>
              <el-switch v-model="miniReply.supplemental" />
            </div>
          </template>
        </div>
        <div v-if="miniDetail" class="phone-footer">
          <el-button v-can="'consult:forward'" type="primary" round :loading="miniSubmitting" @click="submitMiniReply">提交回复</el-button>
        </div>
      </div>
    </el-dialog>
  </div>
</template>
<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import {
  ArrowLeft,
  Bell,
  ChatDotRound,
  CircleCheck,
  CircleClose,
  Close,
  CopyDocument,
  Document,
  EditPen,
  Monitor,
  More,
  Picture,
  Plus,
  Promotion,
  Search,
  Upload,
  User
} from '@element-plus/icons-vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import {
  closeConsultationById,
  createConsultation,
  createConsultationFollowUpById,
  forwardConsultationReplyToUserById,
  getConsultationById,
  getConsultationPage,
  getPatientPage,
  getConsultationStats,
  getConsultationsByPatientId,
  markConsultationReplyReadById,
  replyMyConsultationById,
  resolveConsultationById,
  updateConsultationInternalNoteById,
  getDoctorsOptions,
  getDictDepartmentList,
  uploadFile
} from '../../api/index.js'
import {
  HEALTH_STATUS_TAG,
  HEALTH_STATUS_TEXT,
  formatTime,
  isMissing,
  resolveFileUrl,
  toPage
} from '../../utils/index.js'
import {
  CONSULT_STATUS_TAG,
  CONSULT_STATUS_TEXT,
  MISSING_TEXT,
  PRIORITY_TAG,
  PRIORITY_TEXT,
  URGENCY_OPTIONS,
  URGENCY_TAG,
  URGENCY_TEXT,
  avatarColor,
  displayText,
  doctorViewStatus,
  fileNameFromUrl,
  isImageFile,
  maskPhone,
  parseAttachmentList,
  patientDisease,
  patientHealthSummary,
  patientMeta,
  patientNo,
  patientSurgery,
  patientSymptom
} from './utils.js'
import { useAuthStore } from './../../stores/auth'

/* ----------------------------- 常量 ----------------------------- */
const UPLOAD_ACCEPT = '.jpg,.jpeg,.png,.gif,.webp,.bmp,.pdf,.doc,.docx,.xls,.xlsx'
const QUICK_REPLY_TIPS = ['建议复查血常规', '建议提前复诊', '继续观察症状']
const PAGE_SIZE = 20
const auth = useAuthStore()

/* ----------------------------- 页面级状态 ----------------------------- */
const pageLoading = ref(false)
// 顶部大盘：全部，不受选中患者影响
const globalStats = reactive({ total: 0, pending: 0, replied: 0, closed: 0 })
// 当前选中患者的统计（记录tab内的 statsItem）
const patientStats = reactive({ total: 0, pending: 0, replied: 0, closed: 0 })

// 左侧用户面板
const patientKeyword = ref('')
const patientLoading = ref(false)
const patientCards = ref([])
const selectedPatientId = ref('')
//  当前选中患者完整对象
const selectedPatient = ref(null)
const selectedPatientCache = ref({})
const patientConsultSummaries = ref({})
const selectedPatientConsultSummary = computed(
  () => patientConsultSummaries.value[String(selectedPatientId.value)] || {}
)

// 右侧 tab 与留言记录
const activeTab = ref(auth.can('consult:create') ? 'create' : 'record')
const recordLoading = ref(false)
const recordList = ref([])
const recordTotal = ref(0)
const recordPage = ref(1)
const recordPageSize = ref(PAGE_SIZE)

// 基础字典
const doctorOptions = ref([])
const departmentOptions = ref([])


// 详情
const detailLoading = ref(false)
const detailData = ref(null)
const internalNote = ref('')

// 弹窗
const profileVisible = ref(false)
const followUpVisible = ref(false)
const miniVisible = ref(false)
const miniDetail = ref(null)
// 发起留言表单
const createEmptyForm = () => ({
  subject: '',
  content: '',
  patientContext: '',
  note: '',
  urgency: 'NORMAL',
  expectedReplyAt: '',
  doctorIds: [],
  attachments: []
})
const form = reactive(createEmptyForm())
const formUploading = ref(false)
const submitting = ref(false)

// 再次留言表单
const followUpForm = reactive(createEmptyForm())
const followUpUploading = ref(false)

// 医生小程序回复（提交接口待确认，暂不接入）
const miniReply = reactive({ content: '', attachments: [], supplemental: false })
const miniUploading = ref(false)
const miniSubmitting = ref(false)

/* ----------------------------- 计算属性 ----------------------------- */
const totalUnread = computed(() =>
  patientCards.value.reduce((sum, item) => sum + (Number(item.unreadReplies) || 0), 0)
)

const filteredPatientCards = computed(() => {
  const keyword = patientKeyword.value.trim().toLowerCase()
  if (!keyword) return patientCards.value
  return patientCards.value.filter((item) => {
    const name = String(item.patientName || '').toLowerCase()
    const no = String(item.patientId || '').toLowerCase()
    return name.includes(keyword) || no.includes(keyword)
  })
})

const selectedPatientLabel = computed(() => {
  if (!selectedPatient.value) return ''
  const p = selectedPatient.value
  return p.patientName ? `${p.patientName}（P${p.patientId}）` : `P${p.patientId}`
})

const detailAttachments = computed(() =>
  detailData.value ? parseAttachmentList(detailData.value.consultation?.attachmentJson) : []
)

const detailImageUrls = computed(() =>
  detailAttachments.value.filter((file) => isImageFile(file.fileName)).map((file) => resolveFileUrl(file.fileUrl))
)

const sortedReplies = computed(() => {
  const replies = detailData.value?.replies || []
  return [...replies].sort((a, b) => new Date(b.createTime || 0).getTime() - new Date(a.createTime || 0).getTime())
})

const repliedDoctorIds = computed(() => {
  const set = new Set()
    ; (detailData.value?.replies || []).forEach((reply) => {
      if (reply.doctorId !== undefined && reply.doctorId !== null) set.add(String(reply.doctorId))
    })
  return set
})

/* ----------------------------- 医生字典辅助 ----------------------------- */
const doctorMap = computed(() => {
  const map = new Map()
  doctorOptions.value.forEach((doc) => map.set(String(doc.id), doc))
  return map
})

const departmentMap = computed(() => {
  const map = new Map()
  departmentOptions.value.forEach((dept) => map.set(String(dept.id), dept))
  return map
})

const getDoctor = (doctorId) => doctorMap.value.get(String(doctorId))

const doctorName = (doctorId) => getDoctor(doctorId)?.name || `医生${String(doctorId ?? '').slice(-4) || ''}`

const doctorTitleDept = (doctorId) => {
  const doc = getDoctor(doctorId)
  if (!doc) return MISSING_TEXT
  const dept = departmentMap.value.get(String(doc.departmentId))?.name
  return [doc.title, dept].filter(Boolean).join('·') || MISSING_TEXT
}

const resolveAvatar = (doctorId) => {
  const avatar = getDoctor(doctorId)?.avatar
  return avatar ? resolveFileUrl(avatar) : ''
}

const doctorOptionLabel = (doc) => {
  const dept = departmentMap.value.get(String(doc.departmentId))?.name
  return [doc.name, [doc.title, dept].filter(Boolean).join('·')].filter(Boolean).join('｜')
}

const patientAvatarUrl = (patient) => {
  const patientId = String(patient?.patientId || patient?.id || '')
  const cached = patientId ? selectedPatientCache.value[patientId] : null
  const sources = [patient, cached, patient?.profile, patient?.patient].filter(Boolean)
  const avatarKeys = [
    'avatar',
    'avatarUrl',
    'headImg',
    'headImgUrl',
    'headImage',
    'headImageUrl',
    'photo',
    'photoUrl',
    'portrait'
  ]
  for (const source of sources) {
    for (const key of avatarKeys) {
      const value = source[key]
      const url = typeof value === 'object' && value !== null
        ? value.fileUrl || value.url || value.path
        : value
      if (!isMissing(url)) return resolveFileUrl(url)
    }
  }
  return ''
}

/* ----------------------------- 数据加载 ----------------------------- */
const fetchGlobalStats = async () => {
  try {
    // 不带 patientId，取全站大盘
    const data = await getConsultationStats({})
    globalStats.total = Number(data?.total) || 0
    globalStats.pending = Number(data?.pending) || 0
    globalStats.replied = Number(data?.replied) || 0
    globalStats.closed = Number(data?.closed) || 0
  } catch (error) {
    ElMessage.error('全局统计加载失败')
  }
}

const fetchPatientStats = async (pid) => {
  if (!pid) {
    patientStats.total = 0
    patientStats.pending = 0
    patientStats.replied = 0
    patientStats.closed = 0
    return
  }
  try {
    const data = await getConsultationStats({ patientId: String(pid) })
    patientStats.total = Number(data?.total) || 0
    patientStats.pending = Number(data?.pending) || 0
    patientStats.replied = Number(data?.replied) || 0
    patientStats.closed = Number(data?.closed) || 0
  } catch (error) {
    ElMessage.error('患者统计加载失败')
  }
}


// 左侧用户列表直接使用患者分页接口，并兼容页面沿用的 patientId/patientName 字段
const fetchPatientCards = async () => {
  patientLoading.value = true
  try {
    const data = await getPatientPage({ page: 1, pageSize: 100 })
    const page = toPage(data)
    const merged = new Map()
    page.list.forEach((row) => {
      const rawPatientId = row?.id ?? row?.patientId
      if (rawPatientId === undefined || rawPatientId === null || rawPatientId === '') return
      const patientId = String(rawPatientId)
      merged.set(patientId, {
        ...row,
        id: patientId,
        patientId,
        patientName: row.name || row.patientName || '',
        disease: row.diseaseIntro || row.disease || ''
      })
    })
    patientCards.value = Array.from(merged.values())
    if (selectedPatientId.value) {
      const latestSelected = merged.get(String(selectedPatientId.value))
      if (latestSelected) selectedPatient.value = latestSelected
    }
  } catch (error) {
    patientCards.value = []
    ElMessage.error('用户列表加载失败')
  } finally {
    patientLoading.value = false
  }
}


const fetchRecords = async () => {
  recordLoading.value = true
  const patientId = String(selectedPatientId.value || '')
  try {
    const params = { page: recordPage.value, pageSize: recordPageSize.value }
    const data = patientId
      ? await getConsultationsByPatientId(patientId, params)
      : await getConsultationPage(params)
    const page = toPage(data)
    recordList.value = page.list
    recordTotal.value = page.total
    if (patientId && patientId === String(selectedPatientId.value)) {
      const summarySource = page.list.find(
        (item) => String(item.patientId ?? item.consultation?.patientId ?? '') === patientId
      ) || page.list[0]
      if (summarySource) {
        const previous = patientConsultSummaries.value[patientId] || {}
        patientConsultSummaries.value[patientId] = {
          symptoms: summarySource.symptoms ?? previous.symptoms,
          recentCommunicationSummary:
            summarySource.recentCommunicationSummary ?? previous.recentCommunicationSummary
        }
      }
    }
  } catch (error) {
    ElMessage.error('留言记录加载失败')
  } finally {
    recordLoading.value = false
  }
}



const loadBaseOptions = async () => {
  try {
    const [doctors, departments] = await Promise.all([getDoctorsOptions(), getDictDepartmentList()])
    doctorOptions.value = Array.isArray(doctors) ? doctors : []
    departmentOptions.value = Array.isArray(departments) ? departments : []
  } catch (error) {
    ElMessage.error('医生 / 科室字典加载失败')
  }
}
/* ----------------------------- 左侧患者卡片辅助 ----------------------------- */
const patientCardNo = (item) => {
  const cached = selectedPatientCache.value[item.patientId]
  return cached ? patientNo(cached) || `P${item.patientId}` : `P${item.patientId}`
}

const patientCardMeta = (item) => {
  const cached = selectedPatientCache.value[item.patientId]
  return cached ? patientMeta(cached) || '—' : '—'
}

const patientCardDisease = (item) => {
  const cached = selectedPatientCache.value[item.patientId]
  if (cached) {
    const disease = patientDisease(cached) || patientSymptom(cached)
    return disease || MISSING_TEXT
  }
  return MISSING_TEXT
}

const selectPatient = async (item) => {
  // 保存选中患者完整对象
  selectedPatient.value = item
  selectedPatientId.value = String(item.patientId)
  recordPage.value = 1
  // 只拉该患者统计 + 记录，不碰 globalStats
  await Promise.all([
    fetchPatientStats(selectedPatientId.value),
    fetchRecords()
  ])
}

const refreshAll = async () => {
  await Promise.all([fetchGlobalStats(), fetchPatientCards()])
  if (selectedPatientId.value) {
    await Promise.all([fetchPatientStats(selectedPatientId.value), fetchRecords()])
  } else {
    await fetchRecords()
  }
}


/* ----------------------------- 附件上传 ----------------------------- */
const handleFormUpload = async (option) => {
  formUploading.value = true
  try {
    const url = await uploadFile(option.file, 'attachment')
    form.attachments.push(String(url))
    option.onSuccess?.(url)
    ElMessage.success('附件上传成功')
  } catch (error) {
    option.onError?.(error)
    ElMessage.error('附件上传失败')
  } finally {
    formUploading.value = false
  }
}

const handleFollowUpUpload = async (option) => {
  followUpUploading.value = true
  try {
    const url = await uploadFile(option.file, 'attachment')
    followUpForm.attachments.push(String(url))
    option.onSuccess?.(url)
    ElMessage.success('附件上传成功')
  } catch (error) {
    option.onError?.(error)
    ElMessage.error('附件上传失败')
  } finally {
    followUpUploading.value = false
  }
}

const removeFormAttachment = (index) => form.attachments.splice(index, 1)

const openFile = (url) => {
  const resolved = resolveFileUrl(url)
  window.open(resolved, '_blank', 'noopener')
}

/* ----------------------------- 发起留言 ----------------------------- */
const resetForm = () => {
  Object.assign(form, createEmptyForm())
}

const submitConsultation = async () => {
  if (!selectedPatient.value) {
    ElMessage.warning('请先在左侧选择用户')
    return
  }
  if (isMissing(form.subject)) {
    ElMessage.warning('请输入主题')
    return
  }
  if (isMissing(form.content)) {
    ElMessage.warning('请输入留言正文')
    return
  }
  submitting.value = true
  try {
    const payload = {
      patientId: String(selectedPatient.value.patientId),
      subject: form.subject,
      content: form.content,
      patientContext: form.patientContext || undefined,
      note: form.note || undefined,
      urgency: form.urgency,
      expectedReplyAt: form.expectedReplyAt || undefined,
      doctorIds: form.doctorIds.map((id) => String(id)),
      attachments: form.attachments
    }
    await createConsultation(payload)
    ElMessage.success('留言提交成功')
    resetForm()
    activeTab.value = 'record'
    recordPage.value = 1
    await refreshAll()
  } catch (error) {
    ElMessage.error('留言提交失败')
  } finally {
    submitting.value = false
  }
}
/* ----------------------------- 留言详情 ----------------------------- */
const composePatientContext = (patient) => {
  if (!patient) return MISSING_TEXT
  const parts = []
  const disease = patientDisease(patient)
  if (disease) parts.push(`疾病：${disease}`)
  const surgery = patientSurgery(patient)
  if (surgery) parts.push(`手术类型：${surgery}`)
  const currentSymptomsSummary = patientSymptom(patient)
  if (currentSymptomsSummary) parts.push(`主要症状：${currentSymptomsSummary}`)
  return parts.length ? parts.join('；') : MISSING_TEXT
}

const replyImageUrls = (attachmentJson) =>
  parseAttachmentList(attachmentJson)
    .filter((file) => isImageFile(file.fileName))
    .map((file) => resolveFileUrl(file.fileUrl))

const openDetail = async (id) => {
  detailLoading.value = true
  detailData.value = null
  try {
    const data = await getConsultationById(String(id))
    detailData.value = data
    internalNote.value = data.consultation?.internalNote || ''
    if (data.patient) {
      selectedPatientCache.value[String(data.patient.id)] = data.patient
    }
    // 未读回复并行标记已读（不阻塞渲染）
    const unreadReplies = (data.replies || []).filter((reply) => reply.unread)
    if (unreadReplies.length) {
      Promise.all(
        unreadReplies.map((reply) =>
          markConsultationReplyReadById(String(id), String(reply.id)).catch(() => null)
        )
      ).then(() => {
        unreadReplies.forEach((reply) => {
          reply.unread = false
        })
        fetchPatientCards()
      })
    }
  } catch (error) {
    ElMessage.error('留言详情加载失败')
  } finally {
    detailLoading.value = false
  }
}

const backToList = () => {
  detailData.value = null
  fetchRecords()
}

const copyReply = async (reply) => {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(reply.content || '')
    } else {
      const textarea = document.createElement('textarea')
      textarea.value = reply.content || ''
      document.body.appendChild(textarea)
      textarea.select()
      document.execCommand('copy')
      document.body.removeChild(textarea)
    }
    ElMessage.success('回复内容已复制')
  } catch (error) {
    ElMessage.error('复制失败')
  }
}

const forwardReply = async (reply) => {
  if (!detailData.value) return
  try {
    await ElMessageBox.confirm('确认将该医生回复发送给用户？发送后会进入患者沟通会话。', '发送给用户', {
      confirmButtonText: '发送',
      cancelButtonText: '取消',
      type: 'info'
    })
  } catch (action) {
    return
  }

  try {
    // 核心发送动作
    await forwardConsultationReplyToUserById(
      String(detailData.value.consultation.id),
      String(reply.id)
    )

    if (reply.unread) {
      markConsultationReplyReadById(
        String(detailData.value.consultation.id),
        String(reply.id)
      ).catch(err => {
        console.warn('标记已读失败：', err)
      })
      reply.unread = false
    }

    // 主业务成功，先给成功提示
    ElMessage.success('已发送给用户')


    try {
      await Promise.all([fetchPatientCards(), fetchStats()])
    } catch (refreshErr) {

    }
  } catch (error) {
    console.error('转发回复异常：', error)
    ElMessage.error('发送失败')
  }
}


const saveInternalNote = async () => {
  if (!detailData.value) return
  try {
    await updateConsultationInternalNoteById(
      String(detailData.value.consultation.id),
      internalNote.value || ''
    )
    detailData.value.consultation.internalNote = internalNote.value
    ElMessage.success('内部备注已保存')
  } catch (error) {
    ElMessage.error('内部备注保存失败')
  }
}

const confirmResolve = async (id) => {
  try {
    await ElMessageBox.confirm('确认标记该留言为已解决？', '标记已解决', {
      confirmButtonText: '确认',
      cancelButtonText: '取消',
      type: 'success'
    })
  } catch (action) {
    return
  }
  try {
    await resolveConsultationById(String(id))
    ElMessage.success('已标记为已解决')
    await openDetail(String(id))
    await refreshAll()
  } catch (error) {
    ElMessage.error('操作失败')
  }
}

const confirmClose = async (id) => {
  try {
    await ElMessageBox.confirm('确认关闭该留言？关闭后不再接收医生回复。', '关闭留言', {
      confirmButtonText: '确认关闭',
      cancelButtonText: '取消',
      type: 'warning'
    })
  } catch (action) {
    return
  }
  try {
    await closeConsultationById(String(id))
    ElMessage.success('留言已关闭')
    if (detailData.value && String(detailData.value.consultation.id) === String(id)) {
      await openDetail(String(id))
    }
    await refreshAll()
  } catch (error) {
    ElMessage.error('操作失败')
  }
}
/* ----------------------------- 再次留言 ----------------------------- */
const openFollowUp = () => {
  if (!detailData.value) return
  Object.assign(followUpForm, createEmptyForm())
  followUpForm.subject = detailData.value.consultation?.subject
    ? `追问：${detailData.value.consultation.subject}`
    : ''
  followUpForm.patientContext = detailData.value.consultation?.patientContext || ''
  followUpVisible.value = true
}

const submitFollowUp = async () => {
  if (!detailData.value) return
  if (isMissing(followUpForm.subject)) {
    ElMessage.warning('请输入主题')
    return
  }
  if (isMissing(followUpForm.content)) {
    ElMessage.warning('请输入留言正文')
    return
  }
  submitting.value = true
  try {
    const payload = {
      patientId: String(detailData.value.consultation.patientId),
      subject: followUpForm.subject,
      content: followUpForm.content,
      patientContext: followUpForm.patientContext || undefined,
      urgency: followUpForm.urgency,
      expectedReplyAt: followUpForm.expectedReplyAt || undefined,
      doctorIds: followUpForm.doctorIds.map((id) => String(id)),
      attachments: followUpForm.attachments,
      parentId: String(detailData.value.consultation.id)
    }
    await createConsultationFollowUpById(String(detailData.value.consultation.id), payload)
    ElMessage.success('再次留言提交成功')
    followUpVisible.value = false
    recordPage.value = 1
    await refreshAll()
  } catch (error) {
    ElMessage.error('再次留言提交失败')
  } finally {
    submitting.value = false
  }
}

/* ----------------------------- 医生小程序端（可真实提交回复） ----------------------------- */
const openMiniPreview = async (consultationId) => {
  miniReply.content = ''
  miniReply.attachments = []
  miniReply.supplemental = false
  miniDetail.value = null
  miniVisible.value = true
  const targetId = consultationId || detailData.value?.consultation?.id || recordList.value[0]?.consultation?.id
  if (!targetId) return
  try {
    miniDetail.value = await getConsultationById(String(targetId))
  } catch (error) {
    ElMessage.error('留言加载失败，请从留言记录中打开具体留言后再预览')
  }
}

const appendQuickTip = (tip) => {
  miniReply.content = miniReply.content ? `${miniReply.content}\n${tip}` : tip
}

const handleMiniUpload = async (option) => {
  miniUploading.value = true
  try {
    const url = await uploadFile(option.file, 'attachment')
    miniReply.attachments.push(String(url))
    option.onSuccess?.(url)
    ElMessage.success('附件上传成功')
  } catch (error) {
    option.onError?.(error)
    ElMessage.error('附件上传失败')
  } finally {
    miniUploading.value = false
  }
}

const submitMiniReply = async () => {
  if (!miniDetail.value) {
    ElMessage.warning('请先选择一条留言')
    return
  }
  if (isMissing(miniReply.content)) {
    ElMessage.warning('请输入回复内容')
    return
  }
  miniSubmitting.value = true
  try {
    await replyMyConsultationById(String(miniDetail.value.consultation.id), {
      content: miniReply.content,
      attachments: miniReply.attachments,
      supplemental: Boolean(miniReply.supplemental)
    })
    ElMessage.success('医生回复提交成功')
    miniVisible.value = false
    if (detailData.value && String(detailData.value.consultation.id) === String(miniDetail.value.consultation.id)) {
      await openDetail(String(miniDetail.value.consultation.id))
    }
    await Promise.all([fetchStats(), fetchPatientCards(), fetchRecords()])
  } catch (error) {
    ElMessage.error('回复提交失败，请确认当前账号具备医生端权限')
  } finally {
    miniSubmitting.value = false
  }
}

/* ----------------------------- 分页与挂载 ----------------------------- */
const onRecordPageChange = async (page) => {
  recordPage.value = page
  await fetchRecords()
}

onMounted(async () => {
  pageLoading.value = true
  try {
    await loadBaseOptions()
    await refreshAll()
  } finally {
    pageLoading.value = false
  }
})
</script>

<style scoped>
.consult-page {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 20px;
  min-height: 100%;
  box-sizing: border-box;
  background: #f5f7fb;
}

/* 页头 */
.page-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.header-text h2 {
  margin: 0;
  font-size: 20px;
  font-weight: 700;
  color: #111827;
}

.header-text p {
  margin: 6px 0 0;
  font-size: 13px;
  color: #94a3b8;
}

.header-actions {
  display: flex;
  align-items: center;
  gap: 12px;
}

.bell-badge {
  display: inline-flex;
}

/* 统计卡片 */
.stat-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 14px;
}

.stat-grid-item {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 14px;
  margin: 15px 0;
}

.stat-card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 16px 18px;
  background: #fff;
  border: 1px solid #edf1f7;
  border-radius: 12px;
  box-shadow: 0 4px 16px rgba(31, 45, 80, 0.05);
}

.stat-label {
  font-size: 13px;
  color: #64748b;
}

.stat-num {
  font-size: 28px;
  font-weight: 700;
  line-height: 1.2;
}

.stat-num.gray {
  color: #475569;
}

.stat-num.red {
  color: #ef4444;
}

.stat-num.blue {
  color: #2563eb;
}

.stat-num.green {
  color: #10b981;
}

.stat-card small {
  font-size: 12px;
  color: #94a3b8;
}

/* 主布局 */
.consult-layout {
  display: grid;
  grid-template-columns: 1fr minmax(560px, 1fr);
  gap: 16px;
  grid-auto-rows: 1fr;
  align-items: stretch;
  max-height: calc(100vh - 230px);
}

/* 左侧用户面板 */
.patient-panel {
  display: flex;
  flex-direction: column;
  background: #fff;
  border: 1px solid #edf1f7;
  border-radius: 12px;
  box-shadow: 0 4px 16px rgba(31, 45, 80, 0.05);
  overflow: hidden;
  max-height: calc(100vh - 230px);
}

.el-empty {
  max-height: calc(100vh - 230px);
  background: #fff;
  border: 1px solid #edf1f7;
  border-radius: 12px;
  box-shadow: 0 4px 16px rgb(31 45 80 / 5%);
  padding: 18px;
}

.panel-head {
  padding: 16px 16px 8px;
}

.panel-title-row {
  display: flex;
  align-items: center;
  gap: 10px;
}

.panel-head h3 {
  margin: 0;
  font-size: 15px;
  font-weight: 700;
  color: #1f2937;
}

.panel-head p {
  margin: 4px 0 0;
  font-size: 12px;
  color: #94a3b8;
}

.unread-pill :deep(.el-badge__content) {
  position: static;
  transform: none;
  border-radius: 10px;
  padding: 2px 8px;
  font-size: 12px;
}

.search-box {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 8px 16px 12px;
  padding: 8px 12px;
  background: #f1f5f9;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
}

.search-box .el-icon {
  color: #94a3b8;
}

.search-box input {
  flex: 1;
  border: none;
  outline: none;
  background: transparent;
  font-size: 13px;
  color: #1f2937;
}

.patient-scroll {
  flex: 1;
  overflow-y: auto;
  padding: 0 12px 12px;
}


.patient-scroll::-webkit-scrollbar,.main-panel::-webkit-scrollbar {
  width: 6px;
  height: 6px;
}
.patient-scroll::-webkit-scrollbar-track,.main-panel::-webkit-scrollbar-track {
  background: transparent;
  border-radius: 3px;
}
.patient-scroll::-webkit-scrollbar-thumb,.main-panel::-webkit-scrollbar-thumb {
  background: #d8dee8;
  border-radius: 3px;
}
.patient-scroll::-webkit-scrollbar-thumb:hover,.main-panel::-webkit-scrollbar-thumb:hover {
  background: #b6bcc8;
}
.patient-card {
  display: flex;
  gap: 10px;
  width: 100%;
  text-align: left;
  padding: 12px;
  margin-bottom: 10px;
  background: #fff;
  border: 1px solid #e8edf4;
  border-radius: 10px;
  cursor: pointer;
  transition: border-color 0.2s, background 0.2s;
  box-sizing: border-box;
}

.patient-card:hover {
  border-color: #93c5fd;
  background: #f8fbff;
}

.patient-card.selected {
  border-color: #2563eb;
  background: #eff6ff;
  box-shadow: 0 0 0 1px #2563eb inset;
}

.patient-avatar {
  flex-shrink: 0;
  width: 40px;
  height: 40px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #fff;
  font-weight: 700;
  font-size: 16px;
}

.patient-main {
  flex: 1;
  min-width: 0;
}

.patient-title-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.patient-name {
  font-size: 14px;
  font-weight: 700;
  color: #1f2937;
}

.patient-meta {
  display: flex;
  justify-content: flex-start;
  align-items: center;
  gap: 5px
}

.patient-meta,
.patient-disease,
.patient-foot {
  margin-top: 4px;
  font-size: 12px;
  color: #64748b;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.patient-disease {
  color: #475569;
}

.patient-foot {
  color: #2563eb;
}

/* 右侧主面板 */
.main-panel {
  min-width: 0;
  background: #fff;
  border: 1px solid #edf1f7;
  border-radius: 12px;
  box-shadow: 0 4px 16px rgba(31, 45, 80, 0.05);
  padding: 18px;
   max-height: calc(100vh - 230px);
   overflow-y: auto;
}

.content-card {}

.tab-switch {
  display: flex;
  gap: 8px;
  border-bottom: 1px solid #edf1f7;
  margin-bottom: 18px;
}

.tab-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 10px 18px;
  border: none;
  background: transparent;
  font-size: 14px;
  color: #64748b;
  cursor: pointer;
  position: relative;
  border-radius: 8px 8px 0 0;
}

.tab-btn.active {
  color: #2563eb;
  font-weight: 700;
}

.tab-btn.active::after {
  content: '';
  position: absolute;
  left: 12px;
  right: 12px;
  bottom: -1px;
  height: 2px;
  background: #2563eb;
  border-radius: 2px;
}

.tab-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #ef4444;
}

.tab-body {
  min-height: 320px;
}

/* 表单 */
.form-grid-2 {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0 16px;
}

.consult-form :deep(.el-form-item) {
  margin-bottom: 16px;
}

.upload-row {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}

.upload-hint {
  font-size: 12px;
  color: #94a3b8;
}

.form-footer {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  padding-top: 8px;
  border-top: 1px solid #f1f5f9;
}

/* 标签 */
.red-dot-tag {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 1px 8px;
  border-radius: 10px;
  background: #fef2f2;
  color: #ef4444;
  font-size: 12px;
  font-weight: 600;
}

.blue-tag {
  padding: 1px 8px;
  border-radius: 10px;
  background: #eff6ff;
  color: #2563eb;
  font-size: 12px;
  font-weight: 600;
}

/* 附件 chips */
.chip-list {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 10px;

}

.file-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  max-width: 240px;
  padding: 6px 10px;
  background: #f1f5f9;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  font-size: 12px;
  color: #334155;
  cursor: default;
}

.file-chip .chip-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  cursor: pointer;
}

.file-chip .chip-remove {
  color: #94a3b8;
  cursor: pointer;
}

.file-chip .chip-remove:hover {
  color: #ef4444;
}

.attach-thumb {
  width: 72px;
  height: 72px;
  border-radius: 8px;
  border: 1px solid #e2e8f0;
}

/* 留言记录 */
.record-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.record-card {
  padding: 14px 16px;
  border: 1px solid #e8edf4;
  border-radius: 10px;
  cursor: pointer;
  transition: border-color 0.2s, box-shadow 0.2s;
}

.record-card:hover {
  border-color: #93c5fd;
  box-shadow: 0 4px 12px rgba(37, 99, 235, 0.08);
}

.record-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.record-title-line {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.record-subject {
  font-size: 15px;
  color: #1f2937;
}

.record-time {
  font-size: 12px;
  color: #94a3b8;
  white-space: nowrap;
}

.record-content {
  margin: 10px 0 8px;
  font-size: 13px;
  color: #475569;
  line-height: 1.6;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.record-meta {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: #64748b;
  flex-wrap: wrap;
}

.meta-dot {
  color: #cbd5e1;
}

.pager {
  display: flex;
  justify-content: flex-end;
  margin-top: 16px;
}

/* 详情视图 */
.detail-wrap {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.back-link {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  align-self: flex-start;
  border: none;
  background: transparent;
  color: #2563eb;
  font-size: 13px;
  cursor: pointer;
  padding: 4px 0;
}

.back-link:hover {
  text-decoration: underline;
}

.detail-head {
  padding:0 18px;
}

.detail-title-line {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.detail-title-line h3 {
  margin: 0;
  font-size: 17px;
  font-weight: 700;
  color: #111827;
}

.detail-meta {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 10px;
  font-size: 13px;
  color: #64748b;
  flex-wrap: wrap;
}

.detail-actions {
  display: flex;
  gap: 10px;
  margin-top: 14px;
  flex-wrap: wrap;
}

.detail-section {
  padding:0 18px;
}

.section-title {
  margin: 0 0 6px;
  font-size: 15px;
  font-weight: 700;
  color: #1f2937;
}

.section-subtitle {
  margin: 0 0 14px;
  font-size: 12px;
  color: #94a3b8;
}

.section-head-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.content-text {
  margin: 8px 0;
  font-size: 14px;
  color: #334155;
  line-height: 1.7;
  white-space: pre-wrap;
  word-break: break-word;
}

.context-box {
  margin-top: 12px;
  padding: 12px 14px;
  background: #f8fafc;
  border: 1px solid #eef2f7;
  border-radius: 8px;
}

.context-box p {
  margin: 6px 0 0;
  font-size: 13px;
  color: #475569;
  line-height: 1.7;
}

.context-label {
  font-size: 13px;
  font-weight: 600;
  color: #334155;
}

.note-line {
  margin-top: 12px;
  font-size: 13px;
  color: #475569;
  line-height: 1.7;
}

.detail-grid-2 {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
  margin-top: 14px;
}

.grid-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 10px 12px;
  background: #f8fafc;
  border-radius: 8px;
  font-size: 13px;
  color: #334155;
}

.grid-label {
  font-size: 12px;
  color: #94a3b8;
}

.attach-block {
  margin-top: 14px;
}

/* 推送医生 */
.doctor-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 12px;
}

.doctor-card {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px;
  border: 1px solid #e8edf4;
  border-radius: 10px;
  background: #fcfdff;
}

.doctor-info {
  min-width: 0;
  display: flex;
  flex-direction: column;
  /* gap: 6px; */
}

.doctor-name-line {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.doctor-name-line strong {
  font-size: 14px;
  color: #1f2937;
}

.doctor-sub {
  font-size: 12px;
  color: #64748b;
}

/* 医生回复 */
.reply-list {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.reply-card {
  padding: 14px 16px;
  border: 1px solid #e8edf4;
  border-radius: 10px;
  background: #fcfdff;
}

.reply-head {
  display: flex;
  gap: 10px;
  align-items: center;
}

.reply-head-info {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.reply-name-line {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.reply-name-line strong {
  font-size: 14px;
  color: #1f2937;
}

.reply-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 10px;
}

.resolve-footer {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 14px;
  flex-wrap: wrap;
}

/* 用户完整资料弹窗 */
.dialog-title {
  font-size: 17px;
  font-weight: 700;
  color: #111827;
}

.dialog-desc {
  margin: 8px 0 16px;
  font-size: 12px;
  color: #94a3b8;
}

.profile-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px 16px;
  padding: 16px;
  background: #f8fafc;
  border-radius: 10px;
}

.profile-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.profile-span-2 {
  grid-column: span 2;
}

.profile-label {
  font-size: 12px;
  color: #94a3b8;
}

.profile-item strong {
  font-size: 13px;
  font-weight: 600;
  color: #1f2937;
  word-break: break-word;
}

.profile-doctor-head {
  margin: 18px 0 10px;
  font-size: 14px;
  font-weight: 700;
  color: #1f2937;
}

.profile-doctor-list {
  display: grid;
  gap: 16px;
  grid-template-columns: repeat(3, 1fr);
}

.profile-doctor-card {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border: 1px solid #e8edf4;
  border-radius: 10px;
}

.profile-doctor-card strong {
  font-size: 13px;
  color: #1f2937;
}

.profile-doctor-card p {
  margin: 2px 0 0;
  font-size: 12px;
  color: #64748b;
}

/* 医生小程序弹窗（手机框） */
.phone-frame {
  margin-top: 20px;
  border-radius: 16px;
  overflow: hidden;
  border: 1px solid #e2e8f0;
  background: #f5f7fb;
}

.phone-nav {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 20px 16px;
  background: #2563eb;
  color: #fff;
  font-size: 15px;
  font-weight: 600;
}

.phone-body {
  padding: 14px;
  max-height: 480px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.phone-body::-webkit-scrollbar {
  width: 6px;
  height: 6px;
}

.phone-body::-webkit-scrollbar-track {
  background: transparent;
  border-radius: 3px;
}

.phone-body::-webkit-scrollbar-thumb {
  background: #d8dee8;
  border-radius: 3px;
}

.phone-body::-webkit-scrollbar-thumb:hover {
  background: #b6bcc8;
}

.mini-empty {
  padding: 30px 0;
}

.mini-tags {
  display: flex;
  gap: 8px;
}

.mini-patient {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.mini-patient strong {
  font-size: 15px;
  color: #111827;
}

.mini-patient span {
  font-size: 12px;
  color: #64748b;
}

.mini-msg-card {
  padding: 14px;
  background: #fff;
  border-radius: 10px;
  border: 1px solid #e8edf4;
}

.mini-msg-subject {
  font-size: 15px;
  font-weight: 700;
  color: #1f2937;
  margin-right: 5px;
}

.mini-msg-content {
  margin: 8px 0;
  font-size: 13px;
  color: #475569;
  line-height: 1.7;
  white-space: pre-wrap;
}

.mini-msg-note {
  font-size: 12px;
  color: #b45309;
  background: #fffbeb;
  border-radius: 8px;
  padding: 8px 10px;
}

.mini-msg-time {
  margin-top: 8px;
  font-size: 12px;
  color: #94a3b8;
}

.mini-suggest-label {
  font-size: 13px;
  font-weight: 600;
  color: #334155;
  margin-bottom: 8px;
}

.mini-suggest-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.mini-tip-btn {
  padding: 5px 12px;
  border: 1px solid #bfdbfe;
  background: #eff6ff;
  color: #2563eb;
  border-radius: 14px;
  font-size: 12px;
  cursor: pointer;
}

.mini-tip-btn:hover {
  background: #dbeafe;
}

.mini-reply-input :deep(.el-textarea__inner) {
  border-radius: 10px;
}

.mini-attach-row {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  flex-wrap: wrap;
}

.mini-chip-list {
  margin-top: 0;
  max-width: 100%;
}

.mini-chip {
  max-width: 200px;
}

.mini-switch-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 13px;
  color: #334155;
}

.phone-footer {
  padding: 12px 14px;
  background: #fff;
  border-top: 1px solid #e8edf4;
}

.phone-footer .el-button {
  width: 100%;
}

.info-list {
  display: grid;
  gap: 10px;
  grid-template-columns: repeat(2, 1fr);
}

.info-row {
  display: flex;
  justify-content: flex-start;
  align-items: flex-start;
  flex-direction: column;
}

.info-row>div:first-child {
  font-size: 13px;
  color: #9ca3af;
  margin-bottom: 3px;
}

.info-row-full {
  grid-column: 1 / -1;
}

.patient-info-card,
.history-summary-card {
  border: 1px solid #e5e7eb;
  border-radius: 10px;
  padding: 10px 15px;
  margin-bottom: 16px;
  background: #fff;
}

.history-summary-card {
  background: #f0f7ff;
  border-color: #dcebff;
}

.patient-header {
  display: flex;
  align-items: center;
  gap: 16px;
  margin-bottom: 16px;
}

.name-id {
  gap: 10px;

}

.name {
  font-weight: 500;
  color: #222;
  font-size: 15px;
}

.meta {
  margin-top: 6px;
  color: #9ca3af;
  font-size: 13px;
  gap:5px
}

.row-item {
  display: flex;
  align-items: flex-start;
  margin-bottom: 10px;
}

.row-item:last-child {
  margin-bottom: 0;
}

.label {
  color: #9ca3af;
  white-space: nowrap;
  margin-right: 6px;
}

.value {
  color: #222;
  flex: 1;
}

.summary-title {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 16px;
  font-weight: 500;
  color: #165cf5;
  margin-bottom: 10px;
}

.summary-text {
  color: #333;
  line-height: 1.7;
}

.phone-frame h3 {
  margin: 0;
  font-size: 15px;
  font-weight: 700;
  color: #1f2937;
}

.doctor-info .flex-between {
  gap: 5px
}

/* 响应式 */
@media (max-width: 900px) {
  .consult-layout {
    grid-template-columns: 1fr;
  }

  .patient-panel {
    /* max-height: 360px; */
  }

  .stat-grid {
    grid-template-columns: repeat(2, 1fr);
  }
}

@media (max-width: 640px) {

  .form-grid-2,
  .detail-grid-2,
  .profile-grid {
    grid-template-columns: 1fr;
  }

  .profile-span-2 {
    grid-column: span 1;
  }

  .stat-grid {
    grid-template-columns: 1fr;
  }
}
</style>
