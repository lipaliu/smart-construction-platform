"""
审图闭环（质量-4 / 安全-8）：
1. 确定性《公路立体交叉设计细则》(JTG/T D21-2014) 主线及匝道线形指标复算引擎
2. 基于本地 220 本废止标准库的专项施工方案合规与废止引用扫描引擎
"""
import math
import re
import sqlite3

# JTG/T D21-2014 表5.5.1：变速车道路段主线圆曲线最小半径 (m) -> (一般值, 极限值)
MAINLINE_MIN_R = {
    120: (2000.0, 1500.0),
    100: (1400.0, 1000.0),
    80: (900.0, 600.0),
    60: (500.0, 350.0),
}

# JTG/T D21-2014 表5.5.2：互通立交范围内主线最大纵坡 (%) -> (一般值, 最大值)
MAINLINE_MAX_GRADE = {
    120: (2.0, 2.0),
    100: (2.5, 3.0),
    80: (3.0, 3.5),
    60: (3.5, 4.0),
}

# JTG/T D21-2014 表5.5.3：主线竖曲线最小半径 (m) -> (凸一般, 凸识别视距括号值, 凸极限, 凹一般, 凹极限)
MAINLINE_VERT_R = {
    120: (45000.0, 29000.0, 17000.0, 16000.0, 12000.0),
    100: (26000.0, 16000.0, 10000.0, 12000.0, 7500.0),
    80: (15000.0, 9000.0, 4500.0, 7000.0, 4000.0),
    60: (6000.0, 4000.0, 2000.0, 3500.0, 2000.0),
}

# JTG/T D21-2014 表8.2.1 / 表8.2.2：匝道圆曲线最小半径 (m) -> (一般值, 极限值, 不设超高最小半径)
RAMP_MIN_R = {
    80: (280.0, 230.0, 2500.0),
    70: (210.0, 175.0, 2000.0),
    60: (150.0, 120.0, 1500.0),
    50: (100.0, 80.0, 1000.0),
    40: (60.0, 50.0, 600.0),
    35: (45.0, 35.0, 450.0),
    30: (35.0, 25.0, 350.0),
}

# JTG/T D21-2014 表8.3.1：匝道最大纵坡 (%) -> (一般值上/下, 极限值上/下)
RAMP_MAX_GRADE = {
    80: (3.0, 4.0),
    70: (3.5, 4.5),
    60: (4.0, 5.0),
    50: (4.5, 5.5),
    40: (5.0, 6.0),
    35: (5.5, 6.5),
    30: (6.0, 7.0),
}


def evaluate_interchange_geometry(params: dict) -> dict:
    """严格确定性算法核查互通主线及匝道 7 项线形指标"""
    v_main = int(params.get("main_speed", 120))
    v_ramp = int(params.get("ramp_speed", 40))
    if v_main not in MAINLINE_MIN_R:
        v_main = 120
    if v_ramp not in RAMP_MIN_R:
        v_ramp = 40

    main_r = float(params.get("main_min_r", 5600))
    main_grade = float(params.get("main_max_grade", 1.6))
    main_crest_r = float(params.get("main_crest_r", 29000))
    main_sag_r = float(params.get("main_sag_r", 12000))
    ramp_r = float(params.get("ramp_min_r", 60))
    ramp_grade = float(params.get("ramp_max_grade", 3.8))
    ramp_superelev = float(params.get("ramp_superelev", 6.0))
    interchange_name = str(params.get("name", "G4011 上党互通 / 自定义核查方案"))

    items = []

    # 1. 主线圆曲线最小半径
    r_gen, r_lim = MAINLINE_MIN_R[v_main]
    if main_r >= r_gen:
        st, sev = "合格", "ok"
        rsn = f"主线实测最小半径 R={main_r:g}m ≥ {v_main}km/h 规范一般值 {r_gen:g}m（极限值 {r_lim:g}m），满足要求。"
    elif main_r >= r_lim:
        st, sev = "合格（提示）", "warn"
        rsn = f"主线实测 R={main_r:g}m 介于一般值 {r_gen:g}m 与极限值 {r_lim:g}m 之间，满足下限但未达一般值，建议复核变速车道视距。"
    else:
        st, sev = "不合格", "err"
        rsn = f"主线实测 R={main_r:g}m < {v_main}km/h 规范极限值 {r_lim:g}m，违反 JTG/T D21 表5.5.1！"
    items.append({"check_point": "2.1 主线平面：变速车道路段圆曲线最小半径（表5.5.1）", "location": "主线直线曲线及转角表", "ai_result": st, "severity": sev, "reason": rsn})

    # 2. 主线最大纵坡
    g_gen, g_max = MAINLINE_MAX_GRADE[v_main]
    if main_grade <= g_gen:
        st, sev = "合格", "ok"
        rsn = f"主线实测最大纵坡 {main_grade:.2f}% ≤ {v_main}km/h 规范一般值 {g_gen:.1f}%（最大值 {g_max:.1f}%），满足要求。"
    elif main_grade <= g_max:
        st, sev = "合格（提示）", "warn"
        rsn = f"主线实测最大纵坡 {main_grade:.2f}% 超出一般值 {g_gen:.1f}% 但未超最大值 {g_max:.1f}%，提示结合重载车比例复核加减速车道长度修正。"
    else:
        st, sev = "不合格", "err"
        rsn = f"主线实测最大纵坡 {main_grade:.2f}% > {v_main}km/h 规范最大值 {g_max:.1f}%，违反 JTG/T D21 表5.5.2！"
    items.append({"check_point": "2.1 主线纵面：互通范围内主线最大纵坡（表5.5.2）", "location": "主线纵坡及竖曲线表", "ai_result": st, "severity": sev, "reason": rsn})

    # 3. 主线竖曲线最小半径
    c_gen, c_sight, c_lim, s_gen, s_lim = MAINLINE_VERT_R[v_main]
    crest_ok = main_crest_r >= c_lim
    sag_ok = main_sag_r >= s_lim
    if main_crest_r >= c_gen and main_sag_r >= s_gen:
        st, sev = "合格", "ok"
        rsn = f"凸形 R={main_crest_r:g}m ≥ 一般值 {c_gen:g}m，凹形 R={main_sag_r:g}m ≥ 一般值 {s_gen:g}m，全面满足。"
    elif crest_ok and sag_ok:
        st, sev = "合格（提示）", "warn"
        c_note = f"凸形 {main_crest_r:g}m（一般值 {c_gen:g}m / 识别视距括号值 {c_sight:g}m / 极限值 {c_lim:g}m）"
        s_note = f"凹形 {main_sag_r:g}m（一般值 {s_gen:g}m / 极限值 {s_lim:g}m）"
        rsn = f"{c_note}；{s_note}。满足规范下限，但未全部达到一般值，按审图口径提示重点核查分流鼻端识别视距。"
    else:
        st, sev = "不合格", "err"
        rsn = f"主线竖曲线半径突破极限值（凸形实测 {main_crest_r:g}m vs 极限 {c_lim:g}m；凹形实测 {main_sag_r:g}m vs 极限 {s_lim:g}m）！"
    items.append({"check_point": "2.1 主线纵面：主线竖曲线最小半径（表5.5.3）", "location": "主线纵断面及技术指标表", "ai_result": st, "severity": sev, "reason": rsn})

    # 4. 匝道圆曲线最小半径
    rr_gen, rr_lim, rr_no_se = RAMP_MIN_R[v_ramp]
    if ramp_r >= rr_gen:
        st, sev = "合格", "ok"
        rsn = f"匝道最小圆曲线半径 R={ramp_r:g}m ≥ {v_ramp}km/h 规范一般值 {rr_gen:g}m（极限值 {rr_lim:g}m），满足要求。"
    elif ramp_r >= rr_lim:
        st, sev = "合格（提示）", "warn"
        rsn = f"匝道最小 R={ramp_r:g}m 介于一般值 {rr_gen:g}m 与极限值 {rr_lim:g}m 之间，建议核查横净距与防滑安全。"
    else:
        st, sev = "不合格", "err"
        rsn = f"匝道最小 R={ramp_r:g}m < {v_ramp}km/h 规范极限值 {rr_lim:g}m，违反 JTG/T D21 表8.2.1！"
    items.append({"check_point": "2.2 匝道平面：匝道圆曲线最小半径（表8.2.1）", "location": "匝道直线曲线及转角表", "ai_result": st, "severity": sev, "reason": rsn})

    # 5. 匝道不设超高最小半径
    if ramp_r >= rr_no_se:
        st, sev = "合格", "ok"
        rsn = f"匝道 R={ramp_r:g}m ≥ {v_ramp}km/h 不设超高最小半径 {rr_no_se:g}m，可不设置超高。"
    else:
        st, sev = "提示（另项核查）", "warn"
        rsn = f"匝道 R={ramp_r:g}m < {v_ramp}km/h 不设超高最小半径 {rr_no_se:g}m，该曲线段必须设置超高（当前输入超高 {ramp_superelev:.1f}%），需在第9章联动复核超高渐变率。"
    items.append({"check_point": "2.2 匝道平面：不设超高的圆曲线最小半径（表8.2.2）", "location": "匝道超高与路基设计表", "ai_result": st, "severity": sev, "reason": rsn})

    # 6. 匝道最大纵坡
    rg_gen, rg_max = RAMP_MAX_GRADE[v_ramp]
    if ramp_grade <= rg_gen:
        st, sev = "合格", "ok"
        rsn = f"匝道实测最大纵坡 {ramp_grade:.2f}% ≤ {v_ramp}km/h 规范一般值 {rg_gen:.1f}%（极限值 {rg_max:.1f}%），满足要求。"
    elif ramp_grade <= rg_max:
        st, sev = "合格（提示）", "warn"
        rsn = f"匝道最大纵坡 {ramp_grade:.2f}% 介于一般值 {rg_gen:.1f}% 与极限值 {rg_max:.1f}% 之间，提示控制纵坡长度。"
    else:
        st, sev = "不合格", "err"
        rsn = f"匝道最大纵坡 {ramp_grade:.2f}% > {v_ramp}km/h 规范极限值 {rg_max:.1f}%，违反 JTG/T D21 表8.3.1！"
    items.append({"check_point": "2.2 匝道纵面：匝道最大纵坡（表8.3.1）", "location": "匝道纵坡及竖曲线表", "ai_result": st, "severity": sev, "reason": rsn})

    # 7. 匝道合成坡度 (8.3.2) sqrt(i^2 + ih^2) <= 10% (积雪冰冻区 <= 8%, 非积雪一般 <= 10%)
    synth_grade = math.sqrt(ramp_grade ** 2 + ramp_superelev ** 2)
    if synth_grade <= 8.0:
        st, sev = "合格", "ok"
        rsn = f"确定性计算合成坡度 √({ramp_grade:.2f}² + {ramp_superelev:.2f}²) = {synth_grade:.2f}% ≤ 8.0%（及非冰冻区上限 10.0%），排水与行车稳定均优。"
    elif synth_grade <= 10.0:
        st, sev = "合格（提示）", "warn"
        rsn = f"确定性计算合成坡度 = {synth_grade:.2f}% ≤ 10.0%（非积雪冰冻区上限），但高于 8.0%，提示雨雪天气加强路面抗滑与排水。"
    else:
        st, sev = "不合格", "err"
        rsn = f"确定性计算合成坡度 = {synth_grade:.2f}% > 10.0% 规范最大允许值（8.3.2条），存在严重侧滑风险！"
    items.append({"check_point": "2.2 匝道纵面：匝道合成坡度复算（8.3.2条）", "location": "纵坡与超高联动复算", "ai_result": st, "severity": sev, "reason": rsn})

    ok_cnt = sum(1 for x in items if x["severity"] == "ok")
    warn_cnt = sum(1 for x in items if x["severity"] == "warn")
    err_cnt = sum(1 for x in items if x["severity"] == "err")

    return {
        "ok": True,
        "interchange_name": interchange_name,
        "summary": {"total": len(items), "ok": ok_cnt, "warn": warn_cnt, "err": err_cnt},
        "items": items
    }


def scan_construction_plan(conn: sqlite3.Connection, plan_name: str, plan_text: str) -> dict:
    """
    真实基于本地 220 本废止规范库 + 高危强制性条文规则扫描专项施工方案文本
    """
    findings = []
    cur = conn.cursor()
    dep_rows = cur.execute("SELECT std_code, filename, replaced_by FROM documents WHERE status='deprecated' AND std_code != ''").fetchall()

    # 额外补充高频易错废止规范（如 JTG/T F50-2011、JTG F80/1-2004）
    extra_deprecated = [
        ("JTG/T F50-2011", "JTG/T F50-2011 公路桥涵施工技术规范（已废止）", "JTG/T 3650-2020 公路桥涵施工技术规范"),
        ("JTG F80/1-2004", "JTG F80/1-2004 公路工程质量检验评定标准（已废止）", "JTG F80/1-2017 公路工程质量检验评定标准第一册(土建工程)"),
        ("JGJ 130-2001", "JGJ 130-2001 扣件式钢管脚手架安全技术规范（已废止）", "JGJ 130-2011 / GB 55023-2022 施工脚手架通用规范"),
    ]
    norm_text = re.sub(r"\s+", "", plan_text).lower()

    checked_codes = set()
    for code, fname, repl in list(dep_rows) + extra_deprecated:
        norm_code = re.sub(r"[\s/]+", "", code).lower()
        if len(norm_code) < 6 or norm_code in checked_codes:
            continue
        # 同时兼容有无斜杠的写法
        variants = {norm_code, norm_code.replace("jtgt", "jtg/t"), norm_code.replace("f801", "f80/1")}
        matched = False
        for v in variants:
            if v.replace("/", "") in norm_text:
                matched = True
                break
        if matched:
            checked_codes.add(norm_code)
            findings.append({
                "type": "废止规范误引（红线错误）",
                "severity": "err",
                "title": f"检测到引用已废止标准：{code}",
                "detail": f"命中本地废止库记录《{fname}》；必须立即替换为现行标准：《{repl}》。"
            })

    # 规则 2：检测高支模/脚手架高度 >= 24m 是否提及钢管扣件抽样检测 (JTG F90-2015 5.7.21)
    heights = [float(m.group(1)) for m in re.finditer(r"(?:搭设高度|支架高度|架体高度|脚手架高[度]?)[^\d]{0,6}(\d+(?:\.\d+)?)\s*(?:m|米)", plan_text)]
    max_h = max(heights) if heights else 0.0
    if max_h >= 24.0:
        if "抽样检测" in plan_text or "抽检" in plan_text or "壁厚" in plan_text:
            findings.append({
                "type": "高支模强制条文核验",
                "severity": "ok",
                "title": f"架体高度 {max_h:g}m ≥ 24m，已包含钢管/壁厚抽检措施",
                "detail": "符合《JTG F90-2015》第5.7.21条规定（搭设高度24m及以上落地式脚手架钢管、扣件应抽样检测并按实测壁厚验算）。"
            })
        else:
            findings.append({
                "type": "漏项强条预警（红线）",
                "severity": "err",
                "title": f"架体高度 {max_h:g}m ≥ 24m，但方案未写明钢管壁厚与扣件抽样检测！",
                "detail": "违反《JTG F90-2015 公路工程施工安全技术规范》第5.7.21条强制规定，请补充进场抽检批次与实测壁厚参与验算条款。"
            })

    # 规则 3：跨章节立杆间距冲突检测（如正文 0.6×0.9m vs 计算书 0.6×0.6m）
    spacings = re.findall(r"(0\.\d+\s*[×xX*]\s*0\.\d+\s*m?)", plan_text)
    unique_spacings = list(dict.fromkeys(re.sub(r"\s+", "", s).replace("x", "×").replace("X", "×").replace("*", "×") for s in spacings))
    if len(unique_spacings) >= 2:
        findings.append({
            "type": "跨章节参数一致性提示",
            "severity": "warn",
            "title": f"方案中出现多组立杆/网格间距参数：{', '.join(unique_spacings)}",
            "detail": "请重点核对专项方案正文描述与附件力学计算书输入参数是否一致，防止正文间距大于计算书验算间距导致偏于不安全。"
        })

    # 规则 4：检查是否缺失雨后复验/应急预案等必备章节
    if ("脚手架" in plan_text or "支架" in plan_text) and ("排水" not in plan_text and "雨后" not in plan_text):
        findings.append({
            "type": "章节完整性提示",
            "severity": "warn",
            "title": "未检索到支架基础防排水及雨后复验措施",
            "detail": "依据《JTG F90-2015》第5.7.25条，脚手架应设排水措施，遇洪水或大雨浸泡后应重新检验脚手架基础。"
        })

    if not findings:
        findings.append({
            "type": "初筛通过",
            "severity": "ok",
            "title": "未检出明显废止规范误引或高危漏项",
            "detail": "建议继续结合完整附件计算书与总工人工复核确认。"
        })

    return {
        "ok": True,
        "plan_name": plan_name or "未命名专项施工方案",
        "max_height_detected": max_h,
        "findings_count": len(findings),
        "err_count": sum(1 for f in findings if f["severity"] == "err"),
        "warn_count": sum(1 for f in findings if f["severity"] == "warn"),
        "findings": findings
    }
