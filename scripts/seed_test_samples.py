#!/usr/bin/env python3
"""
初始化 SQLite `test_samples` 表，将 7 张高清工地实景测试图复制入库，
并为五大模块预置 30 条地道中国高速施工现场口吻的「输入 / 预期输出」测试样本（每模块 6 条，幂等可重跑）。
"""
import datetime
import glob
import json
import os
import shutil
import sqlite3

PLATFORM_ROOT = os.environ.get(
    "PLATFORM_ROOT",
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
)
DB_PATH = os.path.join(PLATFORM_ROOT, "data", "smart_construction.db")
SAMPLES_DIR = os.path.join(PLATFORM_ROOT, "data", "test_samples")
ARTIFACT_DIR = os.environ.get("ARTIFACT_DIR", SAMPLES_DIR)

os.makedirs(SAMPLES_DIR, exist_ok=True)


def copy_latest(pattern: str, dst_name: str) -> str:
    dst = os.path.join(SAMPLES_DIR, dst_name)
    matches = sorted(glob.glob(os.path.join(ARTIFACT_DIR, pattern)))
    if matches:
        src = matches[-1]
        shutil.copy2(src, dst)
        print(f"[IMAGE] {os.path.basename(src)} -> /test-samples/{dst_name}")
        return f"/test-samples/{dst_name}"
    if os.path.exists(dst):
        print(f"[IMAGE] 已存在复用 -> /test-samples/{dst_name}")
        return f"/test-samples/{dst_name}"
    return ""


def main():
    img_safe = copy_latest("bridge_workers_surveillance_*.jpg", "sample_ppe_safe.jpg")
    img_viol = copy_latest("bridge_deck_surveillance_*.jpg", "sample_ppe_violation.jpg")
    img_crane = copy_latest("china_highway_crane_lifting_safety_*.jpg", "sample_crane_zone.jpg")
    img_defect = copy_latest("concrete_girder_defects_inspection_*.jpg", "sample_bridge_defect.jpg")
    img_scaffold = copy_latest("expressway_bridge_scaffolding_26m_final_*.jpg", "sample_scaffold_edge.jpg")
    img_confined = copy_latest("confined_space_ventilation_entrance_*.jpg", "sample_confined_space.jpg")
    img_crack = copy_latest("highway_widening_longitudinal_crack_inspection_*.jpg", "sample_subgrade_crack.jpg")

    # 6 张从本地 G4011 真实设计 PDF 导出的苏交科 CAD 工程施工图纸
    bp_e_girder = "/test-samples/bp_e_ramp_girder.png" if os.path.exists(os.path.join(SAMPLES_DIR, "bp_e_ramp_girder.png")) else ""
    bp_subgrade = "/test-samples/bp_subgrade_plan.png" if os.path.exists(os.path.join(SAMPLES_DIR, "bp_subgrade_plan.png")) else ""
    bp_m_bridge = "/test-samples/bp_m_ramp_bridge.png" if os.path.exists(os.path.join(SAMPLES_DIR, "bp_m_ramp_bridge.png")) else ""
    bp_shangdang = "/test-samples/bp_shangdang_profile.png" if os.path.exists(os.path.join(SAMPLES_DIR, "bp_shangdang_profile.png")) else ""
    bp_zhenjiang = "/test-samples/bp_zhenjiang_ramp.png" if os.path.exists(os.path.join(SAMPLES_DIR, "bp_zhenjiang_ramp.png")) else ""
    bp_e_rebar = "/test-samples/bp_e_ramp_rebar.png" if os.path.exists(os.path.join(SAMPLES_DIR, "bp_e_ramp_rebar.png")) else ""

    conn = sqlite3.connect(DB_PATH)
    cur = conn.cursor()
    cur.execute("""
        CREATE TABLE IF NOT EXISTS test_samples (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            module_tag TEXT NOT NULL,
            title TEXT NOT NULL,
            sample_type TEXT NOT NULL DEFAULT '现场场景',
            input_payload TEXT DEFAULT '',
            expected_output TEXT NOT NULL,
            image_url TEXT DEFAULT '',
            is_builtin INTEGER DEFAULT 1,
            last_output TEXT DEFAULT '',
            last_run_at TEXT DEFAULT '',
            created_at TEXT NOT NULL
        )
    """)
    cur.execute("DELETE FROM test_samples WHERE is_builtin=1")

    ts = datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    builtin_samples = [
        # ==============================================================
        # 模块 1：安全交底（6 条一线工人 / 班组长真实口语提问）
        # ==============================================================
        ("p1", "明早要上26米高架子干活，出个早班安全视频给大伙看", "高处作业",
         json.dumps({
             "template_id": "high_scaffold",
             "worker_name": "赵建华",
             "team_name": "丹徒枢纽桥梁一班",
             "picked_index": 1,
             "scene_note": "明早七点半要上26米高的盘扣架干活，帮我出个早班安全交底视频给大伙看看注意事项，顺便记一下老赵刚答对的测验。"
         }, ensure_ascii=False),
         "切到 26 米盘扣架实景教学影片，生成交底要点并记一笔赵建华 100 分合格上岗台账。",
         img_scaffold),

        ("p1", "新来架子工老把安全带挂横杆上，出个错题提醒拦住他", "新工考核",
         json.dumps({
             "template_id": "high_scaffold",
             "worker_name": "刘小军",
             "team_name": "镇江南架子工新班组",
             "picked_index": 0,
             "scene_note": "新来的小刘总把安全带顺手挂脚手架横杆上，刚才答题也选错了，帮我出个高处作业提醒先把他拦下不让上岗，让他重看视频再补考。"
         }, ensure_ascii=False),
         "判 0 分未通过并拦截入库，提醒班组长安排重新学习补考。",
         img_scaffold),

        ("p1", "汽车吊马上要吊大梁了，弄个吊装前给工人讲的注意事项", "起重吊装",
         json.dumps({
             "template_id": "crane_lift",
             "worker_name": "周明辉",
             "team_name": "上党顶升吊装一班",
             "picked_index": 1,
             "scene_note": "待会汽车吊要吊箱梁了，帮我给班组出个吊装前安全交底视频，重点讲讲试吊20到30公分、吊臂底下别站人，周师傅刚答对了。"
         }, ensure_ascii=False),
         "播起吊作业实景 AR 交底片，记录周明辉 100 分合格留痕。",
         img_crane),

        ("p1", "有人问挂上钩能不能直接往上吊，帮我拦住并放个安全片", "防违章",
         json.dumps({
             "template_id": "crane_lift",
             "worker_name": "孙强",
             "team_name": "上党顶升吊装二班",
             "picked_index": 0,
             "scene_note": "刚有工人问箱梁挂上钩能不能省事不试吊直接起钩，答题选错了，帮我当场拦下补考，再放一遍起重吊装十不吊的安全视频。"
         }, ensure_ascii=False),
         "切至起重吊装影片并记 0 分未通过拦截记录。",
         img_crane),

        ("p1", "待会要下地道箱室里刷漆，进洞前要先干啥？出个交底", "下洞作业",
         json.dumps({
             "template_id": "confined_space",
             "worker_name": "钱志伟",
             "team_name": "谷阳地道涂装班",
             "picked_index": 1,
             "scene_note": "待会要进谷阳地道箱室里刷防腐漆，进这种有限空间是不是得先吹风半小时、测完气体门口留人盯着才能下？出个交底给大伙放一遍，老钱答题全对。"
         }, ensure_ascii=False),
         "播放有限空间强制通风实景动画，生成老钱 100 分合格台账。",
         img_confined),

        ("p1", "夜班焊工下洞前开早会，直接放一下测气体那段教学画面", "班前观影",
         json.dumps({
             "template_id": "confined_space",
             "worker_name": "陈国庆",
             "team_name": "丹徒钢构焊接班",
             "frame_index": 1,
             "scene_note": "晚上焊工下箱室前大家围在屏幕前开班前会，先直接给我调出测气体红线那一段画面放给大家听，听完再扫码答题。"
         }, ensure_ascii=False),
         "直达有限空间第 2 幕教学画面，不提前交卷，供现场集体学习。",
         img_confined),

        # ==============================================================
        # 模块 2：质量通病（6 条现场工人 / 带班大白话问法）
        # ==============================================================
        ("p2", "刚拆完箱梁模板，侧边坑坑洼洼有蜂窝还带细裂纹，咋防？", "看图问病害",
         json.dumps({
             "category": "桥梁工程",
             "query": "蜂窝麻面",
             "scene_note": "刚把箱梁侧模拆开，侧边看着坑坑洼洼有蜂窝麻面，还带几道小裂纹，帮我查查咋回事、下回浇混凝土要防住哪几点？"
         }, ensure_ascii=False),
         "调出箱梁腹板裂缝与蜂窝麻面预防卡，结合现场缺陷图给出成因、预防措施及 4 项班前必查表。",
         img_defect),

        ("p2", "老路拓宽接茬的地方裂了条长缝，干活时候要盯住哪几件事？", "看图问病害",
         json.dumps({
             "category": "路基拓宽",
             "query": "拼接",
             "scene_note": "刚才路过老路拓宽那段，新老路基接茬的地方拉出一条长缝，黑格栅已经铺了，帮我查查拼接路基防止沉降开裂要盯哪几件事。"
         }, ensure_ascii=False),
         "定位新老路基拼接差异沉降防裂卡，置顶实拍裂缝图并给出台阶内倾与 ≥96% 压实度检查项。",
         img_crack),

        ("p2", "明天要架梁放支座了，怕垫石不平把支座压空，提前查啥？", "干活前排查",
         json.dumps({
             "category": "桥梁工程",
             "query": "支座",
             "scene_note": "明早桥上要架梁落支座，之前听说隔壁工地垫石没找平把支座压空了，帮我拉一份放支座前要提前查哪几样。"
         }, ensure_ascii=False),
         "调出桥梁支座偏位与局部脱空防控卡，列出水准复测与抄垫检查要点。",
         ""),

        ("p2", "淤泥地打水泥搅拌桩怕打断了或者灰浆不匀，干活咋防住？", "干活前排查",
         json.dumps({
             "category": "软基处理",
             "query": "搅拌桩",
             "scene_note": "这片淤泥软地马上要打水泥搅拌桩，最怕后面抽检发现断桩、缩颈或者泥浆没喷匀，帮我列一下干活要盯死哪几点。"
         }, ensure_ascii=False),
         "命中软基水泥搅拌桩通病预防卡，输出提钻速度、水灰比及复搅复打检查表，关联江苏地标。",
         ""),

        ("p2", "箱梁拉完钢筋要往管子里压浆，怎么防止里面没灌满留空洞？", "干活前排查",
         json.dumps({
             "category": "桥梁工程",
             "query": "压浆",
             "scene_note": "箱梁钢绞线刚拉完，下午要往孔道里压水泥浆，怎么防止里面没灌满有空洞以后生锈？给我列几条现场盯着的要点。"
         }, ensure_ascii=False),
         "命中预应力孔道压浆不密实预防卡，列出水胶比、稳压时间与排浆稠度必查项。",
         ""),

        ("p2", "今天桥上同时干浇混凝土、放支座和压浆，易出啥毛病一起发我", "早会排查",
         json.dumps({
             "category": "桥梁工程",
             "query": "",
             "scene_note": "今天桥上好几个班组一起干，既有浇混凝土又有放支座和压浆，把桥梁活最容易出的质量毛病一次发我，早会给大伙提个醒。"
         }, ensure_ascii=False),
         "筛选出桥梁工程全部核心质量通病清单，便于早会逐项排查留痕。",
         ""),

        # ==============================================================
        # 模块 3：AI 视觉违规识别（6 条安全员 / 工人随手拍照提问）
        # ==============================================================
        ("p3", "刚在桥边拍了一张，右边师傅光着头没戴帽也没穿反光衣，帮我查下", "桥边抓拍",
         "刚在丹徒桥边随手拍了一张，左边师傅戴黄帽穿橙背心挺规范，右边干活的师傅光着头没戴安全帽也没穿反光衣，帮我认一下算不算违规。",
         "本地视觉 + 字节模型检出 2 人，精准标红右侧未戴帽无反光衣违章人员并自动生成待整改告警单。",
         img_viol),

        ("p3", "26米高架子顶上拍的，右边那人站在边上好像啥都没戴，赶紧看看", "高空抓拍",
         "26米高盘扣架顶层刚抓拍的照片，左边师傅帽子反光衣安全绳都挂好了，右边站在护栏边上那人好像啥都没戴，赶紧帮我查查要不要叫停。",
         "一阶段本地框选 + 二阶段视觉复核，揪出高处临边未佩戴防护用品人员并推送整改单。",
         img_scaffold),

        ("p3", "吊车干活拉了警戒带，有个穿便装的凑到红白带边上了，算违规不？", "吊装抓拍",
         "汽车吊正在起吊箱梁，旁边已经拉了红白警戒带，刚才有个穿深色便装没戴安全帽的人凑到警戒带边上了，帮我看看违不违规。",
         "识别出吊装禁区旁未穿戴 PPE 的风险人员，及时推送违章告警给现场安全员。",
         img_crane),

        ("p3", "地道洞口抽风机已经架好了，帮我看看门口这俩师傅穿戴合不合规", "洞口抓拍",
         "谷阳地道洞口黄色大风管已经架进去吹风了，门口站着俩师傅一个拿测气仪一个戴头灯准备下洞，帮我看看他俩安全帽反光衣穿戴合规不。",
         "核验有限空间洞口监护人与入舱人员穿戴状态，确认合规不乱误报。",
         img_confined),

        ("p3", "桥面上随便拍了张，那俩拿图纸的师傅帽子和反光衣都戴齐了吧？", "日常抽查",
         "刚才上高架桥面巡查随便拍了一张，图里那两位拿着图纸看尺寸的师傅，安全帽和反光背心都戴齐了吧？帮忙复核一下。",
         "作为全员合规现场样本，检验视觉引擎识别准确且不乱弹假告警。",
         img_safe),

        ("p3", "测一下桥边监控越界报警，有人跨过护栏会不会自动派单整改", "报警演练",
         json.dumps({
             "mode": "simulate_roi",
             "camera_id": "CAM-DT-04",
             "site_name": "丹徒枢纽 M 匝道 1 号桥现浇临边",
             "rule_name": "高处临边没系安全带且越过无护栏警戒线",
             "scene_note": "演练一下桥边监控抓到有人跨过护栏越界，看看系统会不会立刻报警出单、能不能直接点派单整改。"
         }, ensure_ascii=False),
         "立刻生成一条待安全员核实的越界告警单，支持当场测试派单整改与误报入池。",
         ""),

        # ==============================================================
        # 模块 4：规范图纸智搜（6 条一线施工员 / 带班大白话提问，100% 对应 7.9GB 本地 G4011 册数与图号）
        # ==============================================================
        ("p4", "E匝道桥浇箱梁，石子压碎值和钢筋要求是啥？顺便把图纸调出来", "查规范+图纸",
         json.dumps({
             "query": "丹徒枢纽 E匝道桥 箱梁 钢筋 压碎指标",
             "scope": "all",
             "filter_deprecated": True,
             "scene_note": "明天丹徒E匝道桥要浇箱梁混凝土了，石子压碎值和主筋间距要求标准咋说的？顺便把第四册第六分册E匝道桥的图纸位置和图号一起翻出来。"
         }, ensure_ascii=False),
         "输出规范与施工图检索核对文档：含《JTG/T 3650-2020》精确指标条文、第四册第六分册（图号 S6-9-3/S6-9-6）图纸位置及冲突标注。",
         ""),

        ("p4", "新老路基接茬挖台阶和铺黑格栅咋控？图纸和规范对不上听谁的？", "查路基要求",
         json.dumps({
             "query": "路基 拓宽 台阶 拼接",
             "scope": "all",
             "filter_deprecated": True,
             "scene_note": "老路拓宽新老路基接茬挖台阶、铺黑格栅具体怎么干？第二册第一分册新旧路基衔接图和现行规范要是口径不同按哪个来？"
         }, ensure_ascii=False),
         "输出含第二册第一分册（图号 S3-7）与《JTG/T L11-2014》《JTG/T 3610-2019》条文号的检索核对文档，标注跨文件冲突裁决口径。",
         ""),

        ("p4", "关掉旧规范拦截搜一下桥涵石子要求，看看会不会混出作废的老标准", "查旧标准",
         json.dumps({
             "query": "桥涵 施工 混凝土 压碎指标",
             "scope": "all",
             "filter_deprecated": False,
             "scene_note": "把旧规范拦截关掉试一下，搜桥涵混凝土石子压碎指标，看看资料库里老早作废的旧标准 JTJ 041-2000 会不会混出来，顺便给正确替代版本。"
         }, ensure_ascii=False),
         "标红暴露已废止的《JTJ 041-2000》，给出《JTG/T 3650-2020》精确替代条文与冲突警示。",
         ""),

        ("p4", "搭26米高支架，钢管壁厚抽检和临边护栏高度在规范哪一页？", "查安全规范",
         json.dumps({
             "query": "脚手架 支架 安全防护 抽检 临边",
             "scope": "standard",
             "filter_deprecated": True,
             "scene_note": "要搭26米高的盘扣支架，钢管壁厚怎么抽检、边上防护栏杆要做多高，帮我直接翻出《JTG F90-2015》和《JTT 1516-2024》原话和页码。"
         }, ensure_ascii=False),
         "精准召回《JTG F90-2015》第5.7.21条（P31）及《JTT 1508/1516-2024》强条原文，支持导出核对文档与查看原页。",
         ""),

        ("p4", "先别讲大道理，直接帮我把丹徒M匝道1号桥的施工图纸调出来看", "直接翻图纸",
         json.dumps({
             "query": "丹徒枢纽 M匝道 1号桥 桥梁",
             "scope": "design",
             "filter_deprecated": True,
             "scene_note": "我现在就在现场看着梁，不用多讲大道理，直接把第四册第七分册丹徒M匝道1号桥的施工图纸册数、图号和原件调出来给我看！"
         }, ensure_ascii=False),
         "定位第四册第七分册《17 丹徒枢纽M匝道1号桥》（图号 S6-10-3/S6-10-6）高清图纸原件及关联说明。",
         ""),

        ("p4", "镇江南这边软土打搅拌桩，把现行规范和路基图纸一块翻出来给我", "查软基图纸",
         json.dumps({
             "query": "软基 软土 水泥搅拌桩 路基",
             "scope": "all",
             "filter_deprecated": True,
             "scene_note": "镇江南这片软土地下周要开打水泥搅拌桩了，把管用的软基规范和第二册第三分册特殊路基布桩图纸一块找出来给我对对。"
         }, ensure_ascii=False),
         "输出含《JTG/T D31-02-2013》《DB32/T 2283-2024》条文与第二册第三分册（图号 S3-23/S3-24）布桩图位置的核对文档。",
         ""),

        # ==============================================================
        # 模块 5：审图闭环 · 图纸与专项方案合规审查（6 条大白话核图 + 四列审查问题清单 + 6 张 CAD 图 + 现场交底效果图）
        # ==============================================================
        ("p5", "这张0号块图上还写老规范 JTJ 041-2000，主筋±18mm还能按它干不？", "箱梁构造图",
         "手头这张第四册第六分册丹徒E匝道桥0号块箱梁图纸说明里，还写着按老规范 JTJ 041-2000 和 JTG B01-2003 干，主筋间距偏差写 ±18mm，C50石子压碎值写 ≤14%。这现在还能按它干不？帮我出份审查问题清单。",
         "输出标准四列审查问题清单文档（揪出 2 本废止旧标、主筋偏差超标及压碎值超标）+ G4011 CAD 箱梁图与现场交底效果图。",
         bp_e_girder),

        ("p5", "变更单说路基台阶只挖0.8米、压实度按94%控，这样干会不会出事？", "路基布桩图",
         "刚收到镇江南拓宽段的路基变更单，里面说老路边坡挖拼接台阶宽度改成 0.8m，高速上路床压实度降到 94% 控。这样改合不合规、会不会破红线？帮我出份四列审查问题清单。",
         "四列问题清单标红台阶宽度不足（≥1.0m）与压实度破红线（≥96%），附第二册路基 CAD 图与拼接防裂现场交底效果图。",
         bp_subgrade),

        ("p5", "26.5米架子图写间距0.6×0.9，计算书又写0.6×0.6，到底按哪个搭？", "桥型布置图",
         "第四册第七分册M匝道桥这片26.5米高的盘扣支架专项方案，施工图正文写立杆间距 0.6×0.9m，但配套计算书按 0.6×0.6m 算的，而且全文没提钢管壁厚抽检。帮我审查出问题清单和交底图。",
         "四列清单揪出正文与计算书参数矛盾及 ≥24m 漏写壁厚抽检强条（JTG F90-2015 第5.7.21条），配高支模现场交底效果图。",
         bp_m_bridge),

        ("p5", "上党改线图主线半径1350纵坡2.4%、匝道半径45纵坡6.2%，超规范没？", "互通纵断面图",
         "第四册第二分册上党互通改线图刚发下来：主线跑120km/h，平曲线最小半径 1350m、最大纵坡 2.4%；C匝道跑40km/h，最小半径 45m、最大纵坡 6.2%、超高 7.5%。帮我按立交规范出份四列审查清单。",
         "输出《JTG/T D21-2014》四列线形超限审查清单文档 + 上党互通纵断面 CAD 图与现场交底效果图。",
         bp_shangdang),

        ("p5", "指挥部要求石子压碎值≤9%、压实度≥97%，比国标还严，验收听谁的？", "匝道标高图",
         "现场干活拿不准：指挥部发文件要求桥面石子压碎值 ≤9%、路基上路床压实度 ≥97%，比国家规范和原施工图都要严，以后验收到底按指挥部的还是按国标来？出个书面审查口径。",
         "四列审查清单明确「从严指挥部文件/有效变更 > 施工图 > 规范下限」验收口径，附匝道标高图与现场交底效果图。",
         bp_zhenjiang),

        ("p5", "刚改完一版的箱梁和路基图纸说明，帮我过一遍看还有没有冲突", "箱梁钢筋图",
         "这是刚改完一版的E匝道箱梁和路基图纸说明：全篇都改成现行 JTG/T 3650-2020 和 JTG F90-2015 了，主筋间距偏差 ±10mm，C50石子压碎值 ≤10%，25m盘扣架进场抽检钢管壁厚，路基台阶宽 1.5m、压实度 96%。帮我审查确认能下发交底不。",
         "四列审查清单确认 0 项红线问题，全项合规可下发交底，附箱梁钢筋 CAD 图与现场合规交底效果图。",
         bp_e_rebar),
    ]

    for row in builtin_samples:
        cur.execute("""
            INSERT INTO test_samples (module_tag, title, sample_type, input_payload, expected_output, image_url, is_builtin, created_at)
            VALUES (?, ?, ?, ?, ?, ?, 1, ?)
        """, (*row, ts))

    conn.commit()
    total = cur.execute("SELECT COUNT(*) FROM test_samples").fetchone()[0]
    counts = cur.execute("SELECT module_tag, COUNT(*) FROM test_samples GROUP BY module_tag ORDER BY module_tag").fetchall()
    conn.close()
    print(f"\n✅ 本土化测试样本库初始化完成：共写入 {total} 条样本，分布：{counts}")


if __name__ == "__main__":
    main()
