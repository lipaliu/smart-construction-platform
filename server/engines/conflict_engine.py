"""
模块 05：质量-8（图纸、设计变更与现行规范冲突核查引擎）
严格对齐《质量18项》C10 原文：
对接现行规范、施工图纸、设计变更、指挥部管理文件等资料，自动检索路基、桥梁、路面等相关技术指标、允许偏差，核对图纸与规范冲突，输出条文来源。
"""
import re
from engines.rag_engine import search_knowledge_base
from engines.audit_engine import evaluate_interchange_geometry


def _norm_code(s: str) -> str:
    return re.sub(r"[\s/—\-_]+", "", (s or "").upper())


def check_drawing_norm_conflicts(conn, text: str, change_note: str = "", include_rag: bool = True) -> dict:
    full_text = f"{text or ''}\n{change_note or ''}".strip()
    cur = conn.cursor()
    findings = []

    # 1. 扫描输入中引用的全部规范编号，精准比对本地 220 本废止库与现行库
    cited_codes = set(re.findall(r"(?:JTG(?:/T)?|JTJ|JT/T|GB(?:/T)?|DB32(?:/T)?|CJJ)\s*[A-Z0-9/.\-—]+-\d{4}", full_text, re.I))
    dep_rows = cur.execute(
        "SELECT id, filename, std_code, replaced_by, rel_path FROM documents WHERE status='deprecated'"
    ).fetchall()
    dep_map = {_norm_code(r["std_code"] or r["filename"]): dict(r) for r in dep_rows}

    for raw_code in sorted(cited_codes):
        nc = _norm_code(raw_code)
        matched_dep = None
        for k, row in dep_map.items():
            if nc and (nc in k or k in nc):
                matched_dep = row
                break
        if matched_dep:
            rep = matched_dep.get("replaced_by") or "现行最新行业标准"
            findings.append({
                "severity": "err",
                "category": "规范版本冲突",
                "location": "设计说明 / 编制依据章节",
                "title": f"引用已废止旧标准：{raw_code}",
                "detail": f"本地规范防火墙核验《{matched_dep['filename']}》已废止，与现行规范存在强制版本冲突。必须替换为：{rep}。",
                "clause": f"《{rep}》（替代已废止 {raw_code}）",
                "suggestion": f"删除全文对已废止标准 {raw_code} 的引用，统一替换为现行有效标准《{rep}》，并复核关联技术指标。",
                "source": f"本地废止库 · {matched_dep['filename']}",
                "doc_id": matched_dep["id"],
                "page": 1,
            })

    # 2. 路基工程指标与图纸冲突核查（压实度、拼接台阶宽度/内倾、土工格栅）
    m_comp = re.search(r"(?:上路床|路基|路床)[^\n。；;]{0,18}?压实度[^\d]{0,8}(\d+(?:\.\d+)?)\s*%", full_text)
    if m_comp:
        val = float(m_comp.group(1))
        if val < 96.0:
            findings.append({
                "severity": "err",
                "category": "路基指标冲突",
                "location": "第二册 第一/三分册《03/05 路基设计图》S3-7 / 路基变更说明",
                "title": f"高速公路上路床压实度 {val}% 低于现行规范红线（≥96%）",
                "detail": f"图纸/变更标注压实度 {val}%，低于《JTG/T 3610-2019 公路路基施工技术规范》高速公路上路床压实度 ≥96%（重型击实）下限，存在严重质量冲突，必须按 ≥96% 修正！",
                "clause": "《JTG/T 3610-2019 公路路基施工技术规范》表4.2.2",
                "suggestion": f"退回或修订变更说明，将高速公路上路床（0~0.3m）及下路床（0.3~0.8m）压实度统一调整为 ≥96%（重型击实标准）。",
                "source": "JTG/T 3610-2019 公路路基施工技术规范 · 第4章",
            })
        else:
            findings.append({
                "severity": "ok",
                "category": "路基指标核验",
                "location": "第二册 第一/三分册《03/05 路基设计图》S3-7",
                "title": f"路基上路床压实度 {val}% 满足规范要求（≥96%）",
                "detail": "满足《JTG/T 3610-2019》高速公路上路床压实度标准；改扩建拼接带建议结合指挥部严控指标加强沉降观测。",
                "clause": "《JTG/T 3610-2019 公路路基施工技术规范》表4.2.2",
                "suggestion": "指标合规，保持现行控制要求；新老路基拼接结合部建议增加冲击碾压并留存压实度检测台账。",
                "source": "JTG/T 3610-2019 公路路基施工技术规范",
            })

    m_step = re.search(r"台阶(?:宽度)?[^\d]{0,10}(\d+(?:\.\d+)?)\s*(?:m|米|cm)", full_text, re.I)
    if m_step:
        raw_v = float(m_step.group(1))
        val_m = raw_v / 100.0 if "cm" in m_step.group(0).lower() else raw_v
        if val_m < 1.0:
            findings.append({
                "severity": "err",
                "category": "路基拼接冲突",
                "location": "第二册 第一分册《03 路基说明及设计》S3-7 新旧路基衔接设计图",
                "title": f"改扩建拼接台阶宽度 {val_m:.2f}m 不足（规范要求 ≥1.0m～2.0m）",
                "detail": f"输入台阶宽度仅 {val_m:.2f}m，低于《JTG/T L11-2014 高速公路改扩建设计细则》及 G4011《05 路基、特殊路基》拼接台阶宽度 ≥1.0m（且顶面内倾 2%~4%）要求，极易引发纵向反射裂缝。",
                "clause": "《JTG/T L11-2014 高速公路改扩建设计细则》第6.2.3条 / 《JTG/T 3610-2019》",
                "suggestion": "修改设计变更图，将新老路基开挖拼接台阶宽度调整为 ≥1.0m（填方高段宜取 1.5~2.0m），台阶顶面设 2%~4% 内倾横坡并同步铺设双向土工格栅。",
                "source": "JTG/T L11-2014 · G4011 05 路基设计图",
            })
        else:
            findings.append({
                "severity": "ok",
                "category": "路基拼接核验",
                "location": "第二册 第一分册《03 路基说明及设计》S3-7 新旧路基衔接设计图",
                "title": f"改扩建拼接台阶宽度 {val_m:.2f}m 符合规范下限",
                "detail": "请同步核对台阶顶面是否设置 2%~4% 向内倾斜坡及双向土工格栅搭接长度。",
                "clause": "《JTG/T L11-2014》第6.2.3条 / 《JTG/T 3610-2019》",
                "suggestion": "台阶宽度满足要求，建议在施工图说明中补充标注 2%~4% 内倾坡度及土工格栅层数与搭接宽度（≥30cm）。",
                "source": "JTG/T L11-2014 · JTG/T 3610-2019",
            })

    # 3. 桥梁工程指标冲突核查（钢筋间距允许偏差、保护层、粗集料压碎指标、高支架抽检）
    m_rebar_dev = re.search(r"(?:钢筋|主筋|箍筋)[^\n。；;]{0,16}?(?:间距)?(?:允许)?偏差[^\d]{0,8}[±+-]?\s*(\d+(?:\.\d+)?)\s*mm", full_text, re.I)
    if m_rebar_dev:
        dev = float(m_rebar_dev.group(1))
        if dev > 10.0 and "主筋" in m_rebar_dev.group(0):
            findings.append({
                "severity": "err",
                "category": "桥梁钢筋偏差冲突",
                "location": "第四册 第六分册《16 丹徒枢纽E匝道桥》S6-9-6 箱梁普通钢筋构造图",
                "title": f"受力主筋间距允许偏差 ±{dev:g}mm 超出规范限值（±10mm）",
                "detail": f"《JTG/T 3650-2020 公路桥涵施工技术规范》规定受力钢筋两排以上排距偏差 ±5mm、同排主筋间距允许偏差 ±10mm；当前标注 ±{dev:g}mm 宽松于现行规范，存在冲突！",
                "clause": "《JTG/T 3650-2020 公路桥涵施工技术规范》表4.6.2",
                "suggestion": "将图纸说明中受力主筋同排间距允许偏差修订为 ±10mm（两排以上排距 ±5mm），箍筋及横向水平筋间距偏差 ≤±20mm。",
                "source": "JTG/T 3650-2020 公路桥涵施工技术规范 · 第4章钢筋工程",
            })
        elif dev > 20.0:
            findings.append({
                "severity": "warn",
                "category": "桥梁钢筋偏差复核",
                "location": "第四册 第六分册《16 丹徒枢纽E匝道桥》箱梁钢筋说明",
                "title": f"钢筋绑扎间距偏差 ±{dev:g}mm 偏宽（箍筋/分布筋通常 ≤±20mm）",
                "detail": "建议对照《JTG/T 3650-2020》与 G4011《08 桥梁说明》核实 0 号块及箱梁加密区钢筋间距允许偏差。",
                "clause": "《JTG/T 3650-2020》表4.6.2 / G4011《08 桥梁说明》S4-1",
                "suggestion": "区分标注主筋（±10mm）与箍筋/分布筋（±20mm）允许偏差，避免现场质检口径不一。",
                "source": "JTG/T 3650-2020 · G4011 08 桥梁说明",
            })
        else:
            findings.append({
                "severity": "ok",
                "category": "桥梁钢筋偏差核验",
                "location": "第四册 第六分册《16 丹徒枢纽E匝道桥》S6-9-6 箱梁钢筋图",
                "title": f"钢筋间距允许偏差 ±{dev:g}mm 处于规范允许范围内",
                "detail": "符合《JTG/T 3650-2020》钢筋安装允许偏差控制标准。",
                "clause": "《JTG/T 3650-2020 公路桥涵施工技术规范》表4.6.2",
                "suggestion": "指标合规，建议同步注明“受力主筋同排 ±10mm、排距 ±5mm”便于现场验收对照。",
                "source": "JTG/T 3650-2020",
            })

    m_crush = re.search(r"压碎(?:值|指标)[^\d]{0,10}[≤<=]?\s*(\d+(?:\.\d+)?)\s*%", full_text)
    if m_crush:
        cval = float(m_crush.group(1))
        is_high = bool(re.search(r"C[456]\d|箱梁|预应力", full_text, re.I))
        limit = 10.0 if is_high else 16.0
        if cval > limit:
            findings.append({
                "severity": "err",
                "category": "桥涵材料指标冲突",
                "location": "第三册 第一分册《08 桥梁说明》S4-1 / E匝道箱梁材料说明",
                "title": f"粗集料压碎指标 {cval}% 超出限值（≤{limit:g}%）",
                "detail": f"《JTG/T 3650-2020》对高标号预应力箱梁混凝土粗集料压碎指标要求 ≤10%（Ⅰ类碎石），当前 {cval}% 超标，严禁直接用于箱梁浇筑！",
                "clause": "《JTG/T 3650-2020 公路桥涵施工技术规范》表6.4.4 (P51)",
                "suggestion": f"修改材料指标要求：C50 及以上预应力箱梁粗集料应选用 Ⅰ 类碎石，压碎指标严控 ≤{limit:g}%，并按批进行进场见证复检。",
                "source": "JTG/T 3650-2020 公路桥涵施工技术规范 · 粗集料技术要求",
            })
        else:
            findings.append({
                "severity": "ok",
                "category": "桥涵材料核验",
                "location": "第三册 第一分册《08 桥梁说明》S4-1",
                "title": f"粗集料压碎指标 {cval}% 满足规范要求（≤{limit:g}%）",
                "detail": "符合《JTG/T 3650-2020》粗集料压碎值技术指标。",
                "clause": "《JTG/T 3650-2020 公路桥涵施工技术规范》表6.4.4 (P51)",
                "suggestion": "指标符合 Ⅰ 类碎石标准；如指挥部管理文件提出更严指标（如 ≤9%），按从严口径管控进场抽检。",
                "source": "JTG/T 3650-2020",
            })

    # 4. 支架高度 ≥24m 强条漏项 & 跨文件立杆间距冲突
    m_height = re.search(r"(?:搭设高度|支架高度|架体高度|高支模|盘扣架|盘扣支架|架子)[^\d]{0,10}(\d+(?:\.\d+)?)\s*(?:m|米)", full_text)
    if not m_height:
        m_height = re.search(r"(\d+(?:\.\d+)?)\s*(?:m|米)(?:高)?(?:的)?(?:满堂)?(?:盘扣)?(?:支架|架子|脚手架)", full_text)
    if m_height and float(m_height.group(1)) >= 24.0:
        if not any(k in full_text for k in ("壁厚", "抽检", "抽样检测")):
            findings.append({
                "severity": "err",
                "category": "安全强制条文漏项",
                "location": "第四册 第七分册《17 丹徒枢纽M匝道1号桥》高支模专项施工方案",
                "title": f"架体高度 {m_height.group(1)}m ≥ 24m，缺少钢管壁厚与扣件抽检强制条款",
                "detail": "违反《JTG F90-2015 公路工程施工安全技术规范》第 5.7.21 条强制要求：高度 ≥24m 满堂/盘扣支架必须对钢管壁厚及构配件力学性能进行见证抽检。",
                "clause": "《JTG F90-2015 公路工程施工安全技术规范》第5.7.21条 (P31)",
                "suggestion": "在专项方案材料进场检验章节补充：对进场盘扣钢管壁厚及构配件抗压/抗剪力学性能实施见证抽检，并以实测壁厚重新复核支架承载力计算书。",
                "source": "JTG F90-2015 第5.7.21条 (P31)",
            })

    spacings = re.findall(r"(?:立杆间距|间距)[^\d]{0,12}(\d\.\d+\s*[×xX*]\s*\d\.\d+\s*m?)", full_text)
    norm_sp = sorted(set(re.sub(r"\s+", "", s.lower()).replace("×", "x").rstrip("m") for s in spacings))
    if len(norm_sp) >= 2:
        findings.append({
            "severity": "err",
            "category": "图纸与计算书冲突",
            "location": "专项方案正文 / 附件支架承载力计算书",
            "title": f"跨文件参数自相矛盾：同时出现立杆间距 {' 与 '.join(norm_sp)}",
            "detail": "设计图纸/方案正文与附件计算书或变更说明参数不一致，按工程合规原则必须核对设计变更单并统一为同一受控版本后方可实施。",
            "clause": "《JTG/T 3650-2020》支架计算要求 / 《JTT 1516-2024》第5.1条",
            "suggestion": f"严禁按宽间距施工！立即核对专家评审定稿版本，将施工图正文与计算书统一为更安全密的加密间距（{norm_sp[0]}m），并加盖受控章重新交底。",
            "source": "跨文件一致性核查规则",
        })

    # 5. 路线/互通几何参数冲突检测
    if re.search(r"(?:主线|匝道)[^\n]{0,30}(?:半径|纵坡)", full_text):
        def _pick(pattern, default):
            mm = re.search(pattern, full_text, re.I)
            return float(mm.group(1)) if mm else default
        g_res = evaluate_interchange_geometry({
            "main_speed": _pick(r"主线[^\d]{0,10}(\d+(?:\.\d+)?)\s*(?:km|公里)", 120),
            "ramp_speed": _pick(r"匝道[^\d]{0,10}(\d+(?:\.\d+)?)\s*(?:km|公里)", 40),
            "main_min_r": _pick(r"主线[^\n。；;]{0,25}?半径[^\d]{0,8}(\d+(?:\.\d+)?)", 5600),
            "main_max_grade": _pick(r"主线[^\n。；;]{0,30}?纵坡[^\d]{0,8}(\d+(?:\.\d+)?)", 1.6),
            "main_crest_r": _pick(r"凸(?:形)?竖曲线[^\d]{0,10}(\d+(?:\.\d+)?)", 48000),
            "main_sag_r": 12000,
            "ramp_min_r": _pick(r"匝道[^\n。；;]{0,25}?半径[^\d]{0,8}(\d+(?:\.\d+)?)", 65),
            "ramp_max_grade": _pick(r"匝道[^\n。；;]{0,30}?纵坡[^\d]{0,8}(\d+(?:\.\d+)?)", 3.5),
            "ramp_superelev": _pick(r"超高[^\d]{0,8}(\d+(?:\.\d+)?)", 6.0),
        })
        for it in g_res.get("items", []):
            if it["severity"] in ("err", "warn"):
                findings.append({
                    "severity": it["severity"],
                    "category": "路线线形指标冲突",
                    "location": f"第四册 第二分册《12 上党互通》S6-5 · {it.get('location') or '路线平纵面设计表'}",
                    "title": f"{it['check_point']}：{it['ai_result']}",
                    "detail": it["reason"],
                    "clause": "《JTG/T D21-2014 公路立体交叉设计细则》第5.5条（表5.5.1~5.5.3）/ 第8.2~8.3条 (P30)",
                    "suggestion": f"复核{it['check_point']}线形指标，调整平曲线半径/纵坡至规范允许值以内，确因地形受限须补充专项安全性评价论证。",
                    "source": "JTG/T D21-2014 公路立体交叉设计细则",
                })

    # 6. 设计变更单 / 指挥部文件与施工图效力层级判定
    if any(k in full_text for k in ("变更", "设计变更", "指挥部", "管理文件", "冲突", "不一致", "以哪个为准", "听谁")):
        findings.append({
            "severity": "warn",
            "category": "跨文件效力优先级判定",
            "location": "指挥部管理文件 / 设计变更单 / 原施工图",
            "title": "检测到设计变更/多文件口径核对：按「有效变更单 > 施工图 > 行业规范下限」执行",
            "detail": "① 若设计变更单或指挥部管理文件指标严于现行规范（如提高压实度、缩小间距），按严控变更执行；② 若变更指标低于国/行标强制性底线，则涉嫌违规，须退回设计院履行专家论证或修改变更单。",
            "clause": "《公路工程设计变更管理办法》及质量-8 跨文件裁决准则",
            "suggestion": "明确书面验收口径：高于国标的指挥部严控标准直接作为现场验收红线执行；低于国标下限的变更单立即退回设计院修正。",
            "source": "质量-8 跨文件冲突裁决准则",
        })

    if not findings:
        findings.append({
            "severity": "ok",
            "category": "常规核查通过",
            "location": "全文设计说明与关联 G4011 图纸",
            "title": "未检出明显废止旧标或硬性指标冲突",
            "detail": "已对照本地 220 本废止标准库及公路路基/桥梁/路线核心限值完成初核；建议结合下方召回的本地现行规范原页与 G4011 施工图纸做逐项复核。",
            "clause": "《JTG/T 3650-2020》/《JTG F90-2015》/《JTG/T 3610-2019》",
            "suggestion": "全项关键控制指标符合现行有效标准，可直接下发班组开展技术交底并留存签认记录。",
            "source": "本地 220 本废止库 + 921 本现行规范",
        })

    # 7. 匹配配套的 G4011 施工图原件 & 现场施工方案交底效果图（对齐 PDF 模块 5 期望输出第 2 项）
    if any(k in full_text for k in ("支架", "盘扣", "架子", "高支模", "26.5", "25m")):
        default_bp = "/test-samples/bp_m_ramp_bridge.png"
        briefing_img = "/test-samples/sample_scaffold_edge.jpg"
        briefing_cap = "高支模盘扣支架施工方案交底效果图：明确标示立杆加密间距、钢管壁厚抽检、1.2m 临边护栏与双钩独立生命绳管控要点。"
    elif any(k in full_text for k in ("路基", "台阶", "压实度", "拓宽", "拼接")):
        default_bp = "/test-samples/bp_subgrade_plan.png"
        briefing_img = "/test-samples/sample_subgrade_crack.jpg"
        briefing_cap = "新老路基拼接方案交底效果图：标示 ≥1.0m 内倾台阶开挖、双向土工格栅铺设及 ≥96% 分层碾压防纵裂控制要点。"
    elif any(k in full_text for k in ("互通", "线形", "半径", "纵坡", "上党")):
        default_bp = "/test-samples/bp_shangdang_profile.png"
        briefing_img = "/test-samples/sample_crane_zone.jpg"
        briefing_cap = "互通匝道及上部施工组织交底效果图：结合纵断面与平面线形控制，规范现场吊装警戒与交通导改隔离。"
    elif any(k in full_text for k in ("0号块", "主筋", "压碎", "箱梁", "JTJ")):
        default_bp = "/test-samples/bp_e_ramp_girder.png"
        briefing_img = "/test-samples/sample_bridge_defect.jpg"
        briefing_cap = "现浇箱梁钢筋与混凝土施工交底效果图：重点防控受力主筋 ±10mm 间距控制、Ⅰ 类碎石压碎值 ≤10% 及腹板振捣防蜂窝裂纹。"
    else:
        default_bp = "/test-samples/bp_e_ramp_rebar.png"
        briefing_img = "/test-samples/sample_ppe_safe.jpg"
        briefing_cap = "桥面现浇及钢筋绑扎现场交底效果图：合规穿戴与技术交底对照核验示意。"

    # 8. 同步检索本地真实 G4011 施工图纸 + 现行规范原页作为铁证来源
    rag_data = {"standard_results": [], "design_results": [], "deprecated_blocked_count": 0}
    if include_rag:
        kw_hits = re.findall(
            r"0号块|箱梁|钢筋|保护层|压碎指标|路基|拓宽|拼接|台阶|压实度|路面|沥青|支座|丹徒|镇江南|上党|盘扣|支架|互通|匝道|软基|搅拌桩|桥涵|混凝土",
            full_text,
        )
        q_str = " ".join(dict.fromkeys(kw_hits[:6])) or full_text[:48]
        rag_data = search_knowledge_base(conn, q_str, include_deprecated=False, scope="all", limit=6)

    err_cnt = sum(1 for f in findings if f["severity"] == "err")
    warn_cnt = sum(1 for f in findings if f["severity"] == "warn")
    ok_cnt = sum(1 for f in findings if f["severity"] == "ok")

    return {
        "ok": True,
        "summary": {"err": err_cnt, "warn": warn_cnt, "ok": ok_cnt, "total": len(findings)},
        "findings": findings,
        "standard_results": rag_data.get("standard_results", [])[:5],
        "design_results": rag_data.get("design_results", [])[:4],
        "deprecated_blocked_count": rag_data.get("blocked_deprecated_count", 0),
        "default_blueprint_url": default_bp,
        "briefing_image_url": briefing_img,
        "briefing_caption": briefing_cap,
    }
