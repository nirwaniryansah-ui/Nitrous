import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Globe } from 'lucide-react';
import type {
  GmgpDocAccessRole,
  GmgpDocCategory,
  GmgpDocLogAction,
  GmgpDocStatus,
  NcrReportType,
  NcrSeverity,
  OrgSkillLevel,
} from '../types/qmgp';

export type AppLang = 'id' | 'zh';

const LANG_STORAGE_KEY = 'qmgp_app_lang_v1';

const NAV_LABELS: Record<string, { id: string; zh: string }> = {
  dashboard: { id: 'Profil Divisi QM-GP', zh: 'QM-GP 部门概览' },
  prestasi: { id: 'Laporan Prestasi', zh: '表彰与绩效记录' },
  pelanggaran: { id: 'Laporan Pelanggaran', zh: '违规行为报告' },
  capa: { id: 'Evaluasi Tindak Lanjut', zh: '整改与跟进评估' },
  inspection: { id: 'Inspeksi Kualitas Harian', zh: '每日质量检验' },
  operational: { id: 'Laporan Operasi Harian', zh: '每日运行报告' },
  gmgp_docs: { id: 'Pusat Dokumen Divisi', zh: '部门文件中心' },
  score_dashboard: { id: 'Dashboard SCORE', zh: 'SCORE 看板' },
  score_jenis: { id: 'Jenis SCORE', zh: 'SCORE 改善类别' },
  score_penghargaan: { id: 'Penghargaan SCORE', zh: 'SCORE 表彰奖项' },
  ai: { id: 'AI Assistant', zh: '智能助手 (AI)' },
  reports: { id: 'Reports & Analytics', zh: '报表与数据分析' },
  users: { id: 'User Management', zh: '用户与权限管理' },
  settings: { id: 'Settings', zh: '系统设置' },
};

const DOC_CATEGORY_LABELS: Record<
  GmgpDocCategory,
  { id: string; zh: string; shortId: string; shortZh: string; descId: string; descZh: string }
> = {
  ADMINISTRASI: {
    id: '1. ADMINISTRASI',
    zh: '1. 行政管理',
    shortId: 'Administrasi',
    shortZh: '行政',
    descId: 'Surat menyurat, memo internal, disposisi, dan arsip administrasi Divisi GM-GP.',
    descZh: 'GM-GP 部门来往函件、内部备忘录、批示单及行政档案。',
  },
  'KEBIJAKAN & PERATURAN': {
    id: '2. KEBIJAKAN & PERATURAN',
    zh: '2. 政策与规章',
    shortId: 'Kebijakan',
    shortZh: '政策',
    descId: 'Kebijakan internal, peraturan kerja, pedoman tugas, dan ketentuan terkait GM-GP.',
    descZh: '内部政策、工作规章、岗位指引及与 GM-GP 相关的公司制度。',
  },
  'SOP & INSTRUKSI KERJA': {
    id: '3. SOP & INSTRUKSI KERJA',
    zh: '3. SOP 与作业指导',
    shortId: 'SOP & WI',
    shortZh: 'SOP/WI',
    descId: 'Prosedur standar operasional, instruksi kerja, dan panduan teknis pekerjaan.',
    descZh: '标准作业程序 (SOP)、作业指导书 (WI) 及技术操作指南。',
  },
  'PROGRAM KERJA': {
    id: '4. PROGRAM KERJA',
    zh: '4. 工作计划',
    shortId: 'Program Kerja',
    shortZh: '工作计划',
    descId: 'Rencana tahunan, program bulanan, target pencapaian, dan jadwal kegiatan divisi.',
    descZh: '年度工作计划、月度方案、达成目标及部门活动日程。',
  },
  'LAPORAN KEGIATAN': {
    id: '5. LAPORAN KEGIATAN',
    zh: '5. 活动与工作报告',
    shortId: 'Laporan',
    shortZh: '工作报告',
    descId: 'Rekaman laporan harian, mingguan, bulanan, dan hasil pelaksanaan kegiatan.',
    descZh: '日报、周报、月报、活动执行报告及工作成果记录。',
  },
  'EVALUASI & MONITORING': {
    id: '6. EVALUASI & MONITORING',
    zh: '6. 评估与监控',
    shortId: 'Evaluasi',
    shortZh: '评估监控',
    descId: 'Evaluasi program, monitoring target, temuan masalah, dan tindak lanjut perbaikan.',
    descZh: '计划评估、目标监控、问题发现及纠正整改跟踪。',
  },
  'MEETING & KOORDINASI': {
    id: '7. MEETING & KOORDINASI',
    zh: '7. 会议与协调',
    shortId: 'Meeting',
    shortZh: '会议协调',
    descId: 'Undangan, notulen, daftar hadir, hasil koordinasi, dan tindak lanjut rapat.',
    descZh: '会议邀请、纪要、签到表、协调成果及决议跟进。',
  },
  'DATA & ANALISIS': {
    id: '8. DATA & ANALISIS',
    zh: '8. 数据与分析',
    shortId: 'Data & Analisis',
    shortZh: '数据分析',
    descId: 'Rekapitulasi data, statistik operasional, analisis masalah, dan data pendukung.',
    descZh: '数据汇总、运行统计、问题分析及业务支持数据。',
  },
  'PROJECT & IMPROVEMENT': {
    id: '9. PROJECT & IMPROVEMENT',
    zh: '9. 项目与持续改进',
    shortId: 'Project',
    shortZh: '项目改进',
    descId: 'Proposal proyek, inovasi, continuous improvement, dan evaluasi implementasi.',
    descZh: '项目提案、创新方案、持续改进 (CI) 及实施评估。',
  },
  'ARSIP & DOKUMENTASI': {
    id: '10. ARSIP & DOKUMENTASI',
    zh: '10. 档案与资料',
    shortId: 'Arsip',
    shortZh: '档案资料',
    descId: 'Arsip lama, foto kegiatan, video, bukti kerja, dan dokumen historis divisi.',
    descZh: '旧版档案、活动照片、视频、执行凭证及历史资料。',
  },
};

const DOC_SUBCATEGORY_ZH: Record<string, string> = {
  // 1. Administrasi
  'Surat masuk': '收文',
  'Surat keluar': '发文',
  'Memo internal': '内部备忘录',
  Disposisi: '批示单',
  'Dokumen administrasi lainnya': '其他行政文件',
  // 2. Kebijakan & Peraturan
  'Kebijakan internal': '内部政策',
  'Peraturan dan ketentuan kerja': '工作规章制度',
  'Pedoman pelaksanaan tugas': '岗位执行指引',
  'Standar ketentuan operasional': '运行标准规定',
  'Dokumen kebijakan perusahaan terkait GM-GP': '与 GM-GP 相关的公司政策文件',
  // 3. SOP & Instruksi Kerja
  'Standard Operating Procedure (SOP)': '标准作业程序 (SOP)',
  'Work Instruction (WI)': '作业指导书 (WI)',
  'Prosedur pelaksanaan pekerjaan': '作业执行流程',
  'Panduan teknis pekerjaan': '技术作业指南',
  'Standar pelaksanaan kegiatan': '活动执行标准',
  // 4. Program Kerja
  'Rencana kerja tahunan': '年度工作计划',
  'Program kerja bulanan': '月度工作方案',
  'Target pencapaian': '达成目标',
  'Jadwal kegiatan': '活动日程',
  'Rencana pengembangan program': '项目拓展计划',
  // 5. Laporan Kegiatan
  'Laporan harian': '日报',
  'Laporan mingguan': '周报',
  'Laporan bulanan': '月报',
  'Laporan pelaksanaan kegiatan': '活动执行报告',
  'Laporan hasil pekerjaan': '工作成果报告',
  // 6. Evaluasi & Monitoring
  'Evaluasi program kerja': '工作计划评估',
  'Monitoring pelaksanaan kegiatan': '活动执行监控',
  'Evaluasi pencapaian target': '目标达成评估',
  'Temuan permasalahan': '问题发现记录',
  'Tindakan perbaikan dan tindak lanjut': '纠正措施与跟进',
  // 7. Meeting & Koordinasi
  'Undangan rapat': '会议邀请',
  'Notulen rapat': '会议纪要',
  'Daftar hadir rapat': '会议签到表',
  'Hasil koordinasi': '协调结果',
  'Dokumentasi hasil pembahasan': '讨论记录资料',
  'Keputusan dan tindak lanjut rapat': '会议决议与跟进',
  // 8. Data & Analisis
  'Rekapitulasi data': '数据汇总',
  'Data statistik': '统计数据',
  'Analisis permasalahan': '问题分析',
  'Data pendukung pekerjaan': '业务支持数据',
  'Hasil pengolahan dan analisis informasi': '信息处理与分析结果',
  // 9. Project & Improvement
  'Proposal proyek': '项目提案',
  'Program inovasi': '创新项目',
  'Continuous Improvement': '持续改进 (CI)',
  'Rencana pengembangan sistem': '系统开发计划',
  'Laporan progres proyek': '项目进度报告',
  'Hasil implementasi dan evaluasi improvement': '改进实施与评估结果',
  // 10. Arsip & Dokumentasi
  'Arsip dokumen lama': '历史旧档案',
  'Dokumentasi foto kegiatan': '活动照片资料',
  'Dokumentasi video': '视频资料',
  'Bukti pelaksanaan pekerjaan': '工作执行凭证',
  'Dokumen historis': '历史文件',
  'Dokumentasi pendukung lainnya': '其他支持资料',
};

const DOC_STATUS_LABELS: Record<GmgpDocStatus, { id: string; zh: string; descId: string; descZh: string }> = {
  Draft: { id: 'Draft', zh: '草稿', descId: 'Dokumen masih dalam penyusunan', descZh: '文件仍在编制中' },
  'Pending Review': {
    id: 'Menunggu Pemeriksaan',
    zh: '待审核',
    descId: 'Menunggu pemeriksaan',
    descZh: '等待审核检查',
  },
  Approved: { id: 'Disetujui', zh: '已批准', descId: 'Telah disetujui', descZh: '已完成审批通过' },
  Rejected: {
    id: 'Ditolak (Perlu Revisi)',
    zh: '已驳回（需修订）',
    descId: 'Ditolak dan perlu diperbaiki',
    descZh: '已驳回，需修改后重新提交',
  },
  Published: {
    id: 'Diterbitkan',
    zh: '已发布',
    descId: 'Telah diterbitkan dan dapat digunakan',
    descZh: '已正式发布并生效使用',
  },
  Archived: {
    id: 'Diarsipkan',
    zh: '已归档',
    descId: 'Telah diarsipkan atau tidak aktif',
    descZh: '已归档或停止使用',
  },
};

const DOC_ROLE_LABELS: Record<GmgpDocAccessRole, { id: string; zh: string; descId: string; descZh: string }> = {
  Administrator: {
    id: 'Administrator',
    zh: '管理员',
    descId: 'Mengelola seluruh modul dokumen, hak akses, persetujuan, dan penghapusan.',
    descZh: '管理整个文件中心模块、权限分配、审批流程及文件删除。',
  },
  'Pengelola Dokumen': {
    id: 'Pengelola Dokumen',
    zh: '文件管理员',
    descId: 'Mengunggah, mengedit, merevisi, dan mengajukan pemeriksaan dokumen.',
    descZh: '上传、编辑、修订文件并提交审核申请。',
  },
  Approver: {
    id: 'Approver',
    zh: '审批人',
    descId: 'Memeriksa, menyetujui, menolak, menerbitkan, dan mengarsipkan dokumen.',
    descZh: '审核、批准、驳回、发布及归档文件。',
  },
  Viewer: {
    id: 'Viewer',
    zh: '查阅者',
    descId: 'Hanya dapat melihat dan mengunduh dokumen yang diizinkan.',
    descZh: '仅可查看和下载已授权的文件。',
  },
};

const DOC_LOG_ACTION_ZH: Record<GmgpDocLogAction, string> = {
  UPLOAD: '上传文件',
  DOWNLOAD: '下载文件',
  EDIT: '编辑信息',
  REVISION: '版本修订',
  SUBMIT_REVIEW: '提交审核',
  APPROVE: '审批通过',
  REJECT: '驳回退回',
  PUBLISH: '正式发布',
  ARCHIVE: '归档封存',
  RESTORE: '恢复使用',
  DELETE: '删除文件',
  ACCESS_CHANGE: '权限变更',
};

const USER_ROLE_LABELS: Record<string, string> = {
  Administrator: '系统管理员',
  'Admin Statistik': '统计管理员',
  Sekretaris: '秘书',
  'Penguji Billet': '钢坯检验员',
  'Penanggung Jawab': '负责人',
  'Wakil Penanggung Jawab': '副负责人',
  Supervisor: '主管',
  // Legacy label fallbacks for existing records
  'QM-GP Manager': '主管',
  'Quality Supervisor': '主管',
  'Quality Inspector': '钢坯检验员',
  'Quality Analyst': '钢坯检验员',
  Auditor: '钢坯检验员',
};

const NCR_STATUS_LABELS: Record<string, { id: string; zh: string }> = {
  Open: { id: 'Dilaporkan', zh: '已上报' },
  'In Review': { id: 'Dalam Tinjauan', zh: '审核中' },
  'CAPA Required': { id: 'Perlu Tindak Lanjut', zh: '需整改跟进' },
  Verified: { id: 'Terverifikasi', zh: '已核验' },
  Closed: { id: 'Selesai', zh: '已关闭' },
};

const CAPA_STATUS_LABELS: Record<string, { id: string; zh: string }> = {
  Open: { id: 'Terbuka', zh: '待处理' },
  'In Progress': { id: 'Proses Tindak Lanjut', zh: '整改中' },
  Verification: { id: 'Menunggu Evaluasi', zh: '待评估核验' },
  Closed: { id: 'Selesai / Efektif', zh: '已完成/有效' },
};

const VIOLATION_ZH_MAP: Record<string, { title: string; desc: string }> = {
  'Pelanggaran Disiplin Kerja': {
    title: '违反劳动纪律',
    desc: '迟到、旷工、未经允许离岗、上班时间睡觉以及不遵守工作时间规定。',
  },
  'Pelanggaran Keselamatan dan Kesehatan Kerja (K3)': {
    title: '违反安全生产规范 (K3)',
    desc: '未佩戴劳保用品 (PPE)、忽视安全规程，以及采取危及自身或他人安全的行为。',
  },
  'Pelanggaran SOP dan Prosedur Operasional': {
    title: '违反 SOP 与操作规程',
    desc: '未按作业指导书执行、违规使用设备或未按标准流程操作机器。',
  },
  'Pelanggaran Kualitas dan Standar Produk': {
    title: '违反产品质量与标准',
    desc: '篡改检验结果、忽视产品缺陷或未达到公司质量标准要求。',
  },
  'Pelanggaran Etika dan Perilaku': {
    title: '违反职业道德与行为规范',
    desc: '打架斗殴、粗言秽语、恐吓欺凌、骚扰及其他不当失礼行为。',
  },
  'Pelanggaran Keamanan dan Aset Perusahaan': {
    title: '违反安全与公司资产管理',
    desc: '盗窃、损坏设施、擅自带走公司资产以及未经授权进入受限区域。',
  },
  'Pelanggaran Narkoba, Alkohol, dan Zat Terlarang': {
    title: '违反禁毒、禁酒及违禁品规定',
    desc: '携带、吸食、贩卖毒品或在酒精影响下上岗作业。',
  },
  'Pelanggaran Integritas dan Administrasi': {
    title: '违反诚信与行政管理规定',
    desc: '伪造文件、篡改报告、提供虚假信息以及滥用职权。',
  },
  // Legacy / alias titles kept for safety
  'Pelanggaran Penggunaan dan Perawatan Aset Perusahaan': {
    title: '违规使用与保养公司资产',
    desc: '违规使用、疏于保养或故意损坏公司设备资产。',
  },
  'Pelanggaran Etika dan Perilaku Kerja': {
    title: '违反职业道德与工作行为',
    desc: '不当言行、不尊重同事或破坏团队秩序。',
  },
  'Pelanggaran Keamanan dan Kerahasiaan Informasi': {
    title: '违反信息安全与保密规定',
    desc: '泄露公司机密数据或违规传播内部受控文件。',
  },
  'Pelanggaran Administrasi dan Pelaporan': {
    title: '违反行政与汇报规定',
    desc: '漏报、瞒报或未按时提交规定报表与记录。',
  },
  'Pelanggaran Hukum dan Peraturan Perusahaan': {
    title: '违反法律法规及公司制度',
    desc: '违反国家法律法规或公司核心规章制度。',
  },
};

const PRODUCT_CATEGORY_ZH: Record<string, string> = {
  'BAJA LEBAR': '宽钢 (Baja Lebar)',
  'BAJA BALOK': '型钢 (Baja Balok)',
  'BAJA BULAT': '圆钢 (Baja Bulat)',
};

const PRODUCT_CATEGORY_SHORT_ZH: Record<string, string> = {
  'BAJA LEBAR': '宽钢',
  'BAJA BALOK': '型钢',
  'BAJA BULAT': '圆钢',
};

const GROUP_UNIT_ZH: Record<string, string> = {
  PIMPINAN: '管理层与行政支持',
  'CADANGAN KEAHLIAN': '技能储备',
  'KARYAWAN MULTITALENTA': '多能工 / 复合人才',
  'GRUP A': 'A 组',
  'GRUP B': 'B 组',
  'GRUP C': 'C 组',
};

const ORG_POSITION_ZH: Record<string, string> = {
  Supervisor: '主管',
  Sekretaris: '秘书',
  Admin: '行政管理员',
  'Admin Statistik': '统计文员',
  'Cadangan Keahlian': '技能储备人员',
  'Karyawan Multitalenta': '多能工',
  Foreman: '班组长',
  'Wakil Foreman': '副班组长',
  'Penanggung Jawab': '负责人',
  'Wakil Penanggung Jawab': '副负责人',
  Anggota: '成员',
};

const ORG_SKILL_ZH: Record<OrgSkillLevel, string> = {
  1: '1级 — 初级/入门',
  2: '2级 — 辅导作业',
  3: '3级 — 独立/标准',
  4: '4级 — 熟练/精通',
  5: '5级 — 专家/导师',
};

const WEATHER_ZH: Record<string, string> = {
  Cerah: '晴朗',
  Mendung: '多云/阴天',
  Hujan: '下雨',
};

const CONGESTION_ZH: Record<string, string> = {
  Normal: '正常',
  Padat: '拥挤',
  'Sangat Padat': '严重拥挤',
};

const AREA_AVAILABILITY_ZH: Record<string, string> = {
  Cukup: '充足可用',
  Terbatas: '受限',
  'Tidak Tersedia': '不可用',
};

const OP_IMPACT_ZH: Record<string, string> = {
  'Tidak Ada Hambatan': '无阻碍',
  'Pemeriksaan Terhambat': '检验受阻',
  'Inspeksi Terhenti': '检验中断',
  'Inspection delayed': '检验延误',
  'Inspection postponed': '检验推迟',
  'Inspection interrupted': '检验中断',
  'No impact': '无影响',
};

const EVAL_STATUS_ZH: Record<string, string> = {
  OK: 'OK — 合格（符合规格）',
  NG: 'NG — 不合格（不符合规格）',
  HOLD: 'HOLD — 待复检/暂扣',
  PENDING: 'PENDING — 待评估',
};

const COLLAGE_PRESET_ZH: Record<string, string> = {
  'Kebersamaan Tim Divisi QM-GP': 'QM-GP 部门团队凝聚力合影',
  'Solidaritas dan semangat kerja sama seluruh karyawan Divisi QM-GP dalam menjaga mutu.': 'QM-GP 部门全体员工团结协作、共同守护产品质量的风采。',
  'Apresiasi Karyawan Berprestasi QM-GP': 'QM-GP 优秀员工表彰',
  'Penghargaan atas dedikasi, disiplin, dan pencapaian kinerja unggul karyawan terbaik.': '表彰在工作敬业、纪律严明与卓越绩效方面表现突出的优秀员工。',
  'Area Pemeriksaan Slab Baja': '钢坯检验作业区',
  'Pengawasan mutu visual dan dimensi slab baja di kawasan PT IMIP.': 'PT IMIP 园区钢坯外观与尺寸质量监督现场。',
  'Jalur Inspeksi & Pengujian Material': '检验与材料测试产线',
  'Pemeriksaan terpadu Baja Lebar, Balok, dan Bulat sesuai standar PT. TTRI.': '按 PT. TTRI 标准对宽钢、型钢与圆钢进行综合检验。',
  'Koordinasi & Keselamatan Tim QM-GP': 'QM-GP 团队协调与安全',
  'Briefing keselamatan K3 dan sinkronisasi target kerja harian antar grup.': '班前 K3 安全交底及各班组每日工作目标同步。',
  'Pengendalian Kualitas Produk Baja': '钢材产品质量管控',
  'Verifikasi hasil ukur dan dokumentasi mutu sebelum pengiriman.': '发货前的尺寸测量核验与质量档案记录。',
  'Pemberitahuan Budaya Tim: Kebersamaan dan komunikasi lintas grup (Grup A, B, dan C) menjadi fondasi utama keberhasilan pemeriksaan kualitas di Divisi QM-GP PT. TTRI. Seluruh personel diharapkan saling mendukung saat pergantian shift, menjaga etika kerja, serta memastikan informasi temuan lapangan tersampaikan secara jelas dan akurat.':
    '团队文化通知：跨班组（A、B、C 组）的团结协作与有效沟通是 PT. TTRI QM-GP 部门质量检验成功的基石。请全体人员在交接班时互相支持，遵守职业规范，确保现场发现信息传递清晰准确。',
  'Pemberitahuan Penghargaan & Motivasi: Divisi QM-GP memberikan apresiasi resmi kepada karyawan yang menunjukkan konsistensi disiplin kerja, kepatuhan K3, serta ketelitian tinggi dalam inspeksi kualitas baja. Program evaluasi kinerja dilakukan secara berkala untuk mendorong seluruh anggota tim mencapai target operasional dengan integritas penuh.':
    '表彰与激励通知：QM-GP 部门对在工作纪律、K3 安全合规及钢材质量检验严谨度方面表现突出的员工予以正式表彰。部门定期开展绩效评估，激励全体成员秉持诚信原则达成运营目标。',
  'Pemberitahuan Operasional Area Stockpile: Seluruh kegiatan inspeksi visual permukaan dan pengukuran dimensi slab baja wajib dilakukan di jalur aman dengan APD lengkap. Pastikan area penumpukan tertata rapi, pencatatan hasil penerimaan stockpile terinput sesuai shift yang berjalan, dan setiap kendala lokasi atau crane segera dilaporkan kepada Penanggung Jawab grup.':
    '堆场作业通知：所有钢坯外观检验与尺寸测量均须在安全通道内佩戴完整劳保用品进行。请保持堆场整齐有序，按当班次录入堆场验收数据，如遇场地或行车故障须立即向班组负责人汇报。',
  'Pemberitahuan Standar Pemeriksaan Terpadu: Setiap produk Baja Lebar, Baja Balok, dan Baja Bulat harus melalui tahapan pemeriksaan sesuai SOP dan instruksi kerja resmi PT. TTRI. Penguji wajib memeriksa jumlah pemeriksaan secara objektif, memverifikasi kesesuaian spesifikasi sebelum pelepasan material, serta menjaga kelancaran arus jalur inspeksi.':
    '综合检验标准通知：所有宽钢、型钢及圆钢产品必须严格依据 PT. TTRI 官方 SOP 与作业指导书执行检验。检验员须客观核对检验数量，在放行前确认规格符合标准，并保障检验产线顺畅运行。',
  'Pemberitahuan Koordinasi & K3 Harian: Sebelum memulai pekerjaan di setiap shift, seluruh grup wajib melaksanakan briefing K3 dan sinkronisasi target pemeriksaan harian. Terapkan prinsip kehati-hatian dan metode Shisa Kanko (Lihat, Tunjuk, Ucapkan) saat berada di sekitar alat berat, crane, serta area lalu lintas material baja.':
    '每日协调与 K3 安全通知：每班次开工前，各班组须开展 K3 安全交底并同步当日检验目标。在重型设备、行车及钢材吊运区域作业时，请严格执行安全谨慎原则及“指差呼称”（一看、二指、三口呼）确认方法。',
  'Pemberitahuan Pengendalian Mutu Akhir: Dokumentasi hasil ukur, foto bukti kondisi lapangan, serta status kelayakan produk wajib diverifikasi dengan teliti sebelum material dikirim ke pelanggan maupun area lanjutan. Jangan pernah menunda pelaporan cacat produk atau mengabaikan deviasi ukuran guna menjaga reputasi mutu PT. TTRI.':
    '最终质量管控通知：在钢材发运至客户或下道工序前，须严格核验测量数据记录、现场状况照片及产品合格状态。严禁延迟上报产品缺陷或忽视尺寸偏差，以切实维护 PT. TTRI 的质量声誉。',
  'Dokumentasi Divisi QM-GP': 'QM-GP 部门工作记录',
  'Kawasan PT IMIP — Area Pemeriksaan Slab Baja 1': 'PT IMIP 园区 — 1号钢坯检验区',
  'Kawasan PT IMIP — Jalur Inspeksi & Pengujian Slab 2': 'PT IMIP 园区 — 2号钢坯检验与测试线',
};

const PHRASE_ZH: Record<string, string> = {
  'PROFIL DIVISI QM-GP': 'QM-GP 部门简介',
  'Sesuai': '合格/符合',
  'Tidak Sesuai': '不合格/不符',
  'Perlu Evaluasi': '需评估',
  'Di Luar Toleransi': '超出公差',
  'Active': '启用中',
  'Suspended': '已停用',
  'Domestik': '国内市场',
  'Export': '出口市场',
  'OEM / Proyek': 'OEM / 工程项目',
};

interface LanguageContextValue {
  lang: AppLang;
  isZh: boolean;
  dateLocale: string;
  setLang: (next: AppLang) => void;
  toggleLang: () => void;
  tr: (idText: string, zhText: string) => string;
  navLabel: (id: string, fallback?: string) => string;
  docCategoryLabel: (cat: GmgpDocCategory) => string;
  docCategoryShortLabel: (cat: GmgpDocCategory, fallback?: string) => string;
  docCategoryDesc: (cat: GmgpDocCategory, fallback?: string) => string;
  docSubCategoryLabel: (sub: string) => string;
  docStatusLabel: (status: GmgpDocStatus) => string;
  docStatusDesc: (status: GmgpDocStatus, fallback?: string) => string;
  docRoleLabel: (role: GmgpDocAccessRole) => string;
  docRoleDesc: (role: GmgpDocAccessRole, fallback?: string) => string;
  docLogActionLabel: (action: GmgpDocLogAction) => string;
  userRoleLabel: (role: string) => string;
  ncrStatusLabel: (status: string) => string;
  capaStatusLabel: (status: string) => string;
  violationTitle: (title: string) => string;
  violationDesc: (title: string, fallback?: string) => string;
  severityLabel: (reportType: NcrReportType | undefined, severity: NcrSeverity) => string;
  productCategoryLabel: (cat: string, short?: boolean) => string;
  groupUnitLabel: (unit: string) => string;
  orgPositionLabel: (pos: string) => string;
  orgSkillLabel: (level: OrgSkillLevel, fallback?: string) => string;
  weatherLabel: (w: string) => string;
  congestionLabel: (c: string) => string;
  areaAvailabilityLabel: (a: string) => string;
  operationalImpactLabel: (i: string) => string;
  evalStatusLabel: (s: string) => string;
  locationLabel: (loc: string) => string;
  collageText: (text: string) => string;
  brandTitleLabel: (title: string) => string;
  phraseLabel: (text: string) => string;
}

const LanguageContext = createContext<LanguageContextValue | undefined>(undefined);

function readInitialLang(): AppLang {
  try {
    const saved = localStorage.getItem(LANG_STORAGE_KEY);
    return saved === 'zh' ? 'zh' : 'id';
  } catch {
    return 'id';
  }
}

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<AppLang>(readInitialLang);

  const setLang = useCallback((next: AppLang) => {
    setLangState(next);
    try {
      localStorage.setItem(LANG_STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggleLang = useCallback(() => {
    setLang(lang === 'id' ? 'zh' : 'id');
  }, [lang, setLang]);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'id';
      document.title =
        lang === 'zh'
          ? 'QM-GP 部门简介 | PT. TTRI 质量管理与智能分析平台'
          : 'PROFIL DIVISI QM-GP | PT. TTRI';
    }
  }, [lang]);

  const value = useMemo<LanguageContextValue>(() => {
    const isZh = lang === 'zh';
    return {
      lang,
      isZh,
      dateLocale: isZh ? 'zh-CN' : 'id-ID',
      setLang,
      toggleLang,
      tr: (idText, zhText) => (isZh ? zhText : idText),
      navLabel: (id, fallback) => {
        const entry = NAV_LABELS[id];
        if (!entry) return fallback || id;
        return isZh ? entry.zh : entry.id;
      },
      docCategoryLabel: (cat) => {
        const entry = DOC_CATEGORY_LABELS[cat];
        if (!entry) return cat;
        return isZh ? entry.zh : entry.id;
      },
      docCategoryShortLabel: (cat, fallback) => {
        const entry = DOC_CATEGORY_LABELS[cat];
        if (!entry) return fallback || cat;
        return isZh ? entry.shortZh : fallback || entry.shortId;
      },
      docCategoryDesc: (cat, fallback) => {
        const entry = DOC_CATEGORY_LABELS[cat];
        if (!entry) return fallback || '';
        return isZh ? entry.descZh : fallback || entry.descId;
      },
      docSubCategoryLabel: (sub) => (isZh ? DOC_SUBCATEGORY_ZH[sub] || sub : sub),
      docStatusLabel: (status) => {
        const entry = DOC_STATUS_LABELS[status];
        if (!entry) return status;
        return isZh ? entry.zh : entry.id;
      },
      docStatusDesc: (status, fallback) => {
        const entry = DOC_STATUS_LABELS[status];
        if (!entry) return fallback || '';
        return isZh ? entry.descZh : fallback || entry.descId;
      },
      docRoleLabel: (role) => {
        const entry = DOC_ROLE_LABELS[role];
        if (!entry) return role;
        return isZh ? entry.zh : entry.id;
      },
      docRoleDesc: (role, fallback) => {
        const entry = DOC_ROLE_LABELS[role];
        if (!entry) return fallback || '';
        return isZh ? entry.descZh : fallback || entry.descId;
      },
      docLogActionLabel: (action) => (isZh ? DOC_LOG_ACTION_ZH[action] || action : action),
      userRoleLabel: (role) => (isZh ? USER_ROLE_LABELS[role] || role : role),
      ncrStatusLabel: (status) => {
        const entry = NCR_STATUS_LABELS[status];
        if (!entry) return status;
        return isZh ? entry.zh : entry.id;
      },
      capaStatusLabel: (status) => {
        const entry = CAPA_STATUS_LABELS[status];
        if (!entry) return status;
        return isZh ? entry.zh : entry.id;
      },
      violationTitle: (title) => (isZh ? VIOLATION_ZH_MAP[title]?.title || title : title),
      violationDesc: (title, fallback) =>
        isZh ? VIOLATION_ZH_MAP[title]?.desc || fallback || '' : fallback || '',
      severityLabel: (reportType, severity) => {
        if (reportType === 'Prestasi') {
          if (severity === 'Critical') return isZh ? '典范表彰 (特等)' : 'Prestasi Teladan';
          if (severity === 'Major') return isZh ? '突出表现 (一等)' : 'Prestasi Menonjol';
          return isZh ? '良好表扬' : 'Apresiasi Baik';
        }
        if (severity === 'Critical') return isZh ? '严重违规' : 'Pelanggaran Berat';
        if (severity === 'Major') return isZh ? '中度违规' : 'Pelanggaran Sedang';
        return isZh ? '轻微违规' : 'Pelanggaran Ringan';
      },
      productCategoryLabel: (cat, short) => {
        if (!isZh) return cat;
        return short ? PRODUCT_CATEGORY_SHORT_ZH[cat] || cat : PRODUCT_CATEGORY_ZH[cat] || cat;
      },
      groupUnitLabel: (unit) => (isZh ? GROUP_UNIT_ZH[unit] || unit : unit),
      orgPositionLabel: (pos) => (isZh ? ORG_POSITION_ZH[pos] || pos : pos),
      orgSkillLabel: (level, fallback) => (isZh ? ORG_SKILL_ZH[level] || fallback || String(level) : fallback || String(level)),
      weatherLabel: (w) => (isZh ? WEATHER_ZH[w] || w : w),
      congestionLabel: (c) => (isZh ? CONGESTION_ZH[c] || c : c),
      areaAvailabilityLabel: (a) => (isZh ? AREA_AVAILABILITY_ZH[a] || a : a),
      operationalImpactLabel: (i) => (isZh ? OP_IMPACT_ZH[i] || i : i),
      evalStatusLabel: (s) => (isZh ? EVAL_STATUS_ZH[s] || s : s),
      locationLabel: (loc) => {
        if (!isZh) return loc;
        const m = loc.match(/^PEMERIKSAAN\s+(.+)$/i);
        return m ? `${m[1]} 检验区` : loc;
      },
      collageText: (text) => (isZh ? COLLAGE_PRESET_ZH[text] || text : text),
      brandTitleLabel: (title) => {
        if (!isZh) return title;
        if (!title || title.trim().toUpperCase() === 'PROFIL DIVISI QM-GP') {
          return 'QM-GP 部门简介';
        }
        return PHRASE_ZH[title] || title;
      },
      phraseLabel: (text) => (isZh ? PHRASE_ZH[text] || text : text),
    };
  }, [lang, setLang, toggleLang]);

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useLanguage must be used within LanguageProvider');
  }
  return ctx;
}

interface LanguageSwitcherProps {
  variant?: 'light' | 'dark' | 'header';
  className?: string;
}

export function LanguageSwitcher({ variant = 'header', className = '' }: LanguageSwitcherProps) {
  const { lang, setLang } = useLanguage();

  const wrapperClass =
    variant === 'dark'
      ? 'inline-flex items-center gap-1 p-0.5 rounded-lg bg-white/10 border border-white/15'
      : 'inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-slate-100 border border-slate-200';

  const activeBtn =
    variant === 'dark'
      ? 'bg-[#2563A6] text-white shadow-xs'
      : 'bg-[#102A43] text-white shadow-xs';

  const inactiveBtn =
    variant === 'dark'
      ? 'text-slate-300 hover:text-white'
      : 'text-slate-600 hover:text-[#102A43]';

  return (
    <div
      className={`${wrapperClass} shrink-0 ${className}`}
      role="group"
      aria-label="Bahasa / 语言切换"
    >
      <Globe
        className={`w-3.5 h-3.5 ml-1.5 mr-0.5 shrink-0 ${
          variant === 'dark' ? 'text-sky-300' : 'text-[#2563A6]'
        }`}
      />
      <button
        type="button"
        onClick={() => setLang('id')}
        className={`px-2 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
          lang === 'id' ? activeBtn : inactiveBtn
        }`}
        aria-pressed={lang === 'id'}
      >
        ID
      </button>
      <button
        type="button"
        onClick={() => setLang('zh')}
        className={`px-2 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
          lang === 'zh' ? activeBtn : inactiveBtn
        }`}
        aria-pressed={lang === 'zh'}
      >
        中文
      </button>
    </div>
  );
}
