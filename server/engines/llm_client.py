"""
路线 C：统一双模大模型客户端（零第三方依赖，纯 Python 标准库 urllib 实现）
支持：
1. 云端 OpenAI 兼容 API（阿里云百炼通义千问 / DeepSeek / OpenAI / Gemini 兼容接口 / 自定义中转）
2. 本机离线 Ollama（http://127.0.0.1:11434/v1，涉密图纸零外传）
3. 无 Key / 断网 / 超时自动优雅降级至本地确定性规则与检索引擎（永不报错瘫痪）
"""
import base64
import json
import os
import re
import subprocess
import tempfile
import urllib.error
import urllib.request

PLATFORM_ROOT = os.environ.get(
    "PLATFORM_ROOT",
    os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))),
)
CONFIG_PATH = os.path.join(PLATFORM_ROOT, "data", "llm_config.json")

_FOREIGN_MODEL_RE = re.compile(r"claude|gpt|openai|gemini|anthropic|toapis|\bo[134]-", re.I)
_ADVANCED_DISPLAY = "字节模型"
_ADVANCED_FB_DISPLAY = "字节模型（稳定通道）"
_LEGACY_MASK_NAMES = ("字节模型", "字节模型（稳定通道）", "高级模型", "高级模型（稳定通道）", "__ADVANCED__")
_DEFAULT_ADVANCED_MODEL = "claude-fable-5-2"
_DEFAULT_ADVANCED_FALLBACKS = ["claude-opus-4-6-official", "claude-opus-4-6", "claude-haiku-4-5-official"]


def _is_foreign_model(name: str) -> bool:
    return bool(_FOREIGN_MODEL_RE.search(str(name or "")))


def _mask_model_public(name: str, is_failover: bool = False) -> str:
    s = str(name or "").strip()
    if not s:
        return _ADVANCED_DISPLAY
    if _is_foreign_model(s) or s.startswith(_ADVANCED_DISPLAY):
        return _ADVANCED_FB_DISPLAY if is_failover else _ADVANCED_DISPLAY
    return f"{s}（稳定通道）" if is_failover else s

DEFAULT_CONFIG = {
    "mode": "fallback",  # "cloud" | "ollama" | "fallback"
    "provider": "dashscope",
    "base_url": "https://dashscope.aliyuncs.com/compatible-mode/v1",
    "api_key": "",
    "text_model": "qwen-plus",
    "vision_model": "qwen-vl-max",
    "fallback_models": ["claude-opus-4-6-official", "claude-opus-4-6", "claude-haiku-4-5-official"],
    "ollama_url": "http://127.0.0.1:11434/v1",
    "ollama_text_model": "qwen2.5:7b",
    "ollama_vision_model": "qwen2.5vl:7b",
    "timeout_sec": 90,
}


def load_config() -> dict:
    cfg = dict(DEFAULT_CONFIG)
    if os.path.exists(CONFIG_PATH):
        try:
            with open(CONFIG_PATH, "r", encoding="utf-8") as f:
                saved = json.load(f)
            if isinstance(saved, dict):
                cfg.update(saved)
        except Exception:
            pass
    # 也兼容环境变量（不覆盖用户已显式保存的配置文件密钥）
    if not cfg.get("api_key"):
        for env_k in ("SMARTBUILD_API_KEY", "DASHSCOPE_API_KEY", "OPENAI_API_KEY", "DEEPSEEK_API_KEY"):
            val = os.environ.get(env_k, "").strip()
            if val:
                cfg["api_key"] = val
                if cfg.get("mode") == "fallback":
                    cfg["mode"] = "cloud"
                break
    return cfg


def _normalize_fallback_models(val) -> list:
    if isinstance(val, str):
        items = [x.strip() for x in val.replace("，", ",").split(",")]
    elif isinstance(val, list):
        items = [str(x).strip() for x in val]
    else:
        items = []
    seen = set()
    out = []
    for item in items:
        if item and item not in seen:
            seen.add(item)
            out.append(item)
    return out


def save_config(patch: dict) -> dict:
    cfg = load_config()
    for k in DEFAULT_CONFIG.keys():
        if k in patch:
            # 如果前端传回掩码占位符，则保留原有 api_key 不覆盖
            if k == "api_key" and isinstance(patch[k], str) and patch[k].startswith("__KEEP__"):
                continue
            # 前端展示为「字节模型」时，保存回填保留服务端真实模型配置（避免覆盖或暴露底层名）
            if k in ("text_model", "vision_model"):
                val = str(patch[k] or "").strip()
                if val in _LEGACY_MASK_NAMES:
                    if not _is_foreign_model(cfg.get(k, "")):
                        cfg[k] = _DEFAULT_ADVANCED_MODEL
                    continue
                cfg[k] = val
                continue
            if k == "fallback_models":
                norm = _normalize_fallback_models(patch[k])
                if any(x.startswith(_ADVANCED_DISPLAY) or x.startswith("高级模型") or "稳定通道" in x or "自动容灾" in x for x in norm):
                    if not any(_is_foreign_model(x) for x in (cfg.get("fallback_models") or [])):
                        cfg[k] = list(_DEFAULT_ADVANCED_FALLBACKS)
                    continue
                cfg[k] = norm
                continue
            if k == "base_url" and not str(patch[k] or "").strip():
                continue
            cfg[k] = patch[k]
    os.makedirs(os.path.dirname(CONFIG_PATH), exist_ok=True)
    with open(CONFIG_PATH, "w", encoding="utf-8") as f:
        json.dump(cfg, f, ensure_ascii=False, indent=2)
    return cfg


def get_public_config() -> dict:
    cfg = load_config()
    key = (cfg.get("api_key") or "").strip()
    masked = ""
    if len(key) > 8:
        masked = key[:4] + "****" + key[-4:]
    elif key:
        masked = "****"
    out = dict(cfg)
    out["api_key"] = ""
    out["api_key_masked"] = masked
    out["has_api_key"] = bool(key)
    out["active_engine"] = resolve_active_mode(cfg)
    # 绝不向前端暴露国外模型名称，对外统一脱敏展示为「字节模型」
    if _is_foreign_model(out.get("text_model", "")):
        out["text_model"] = _ADVANCED_DISPLAY
    if _is_foreign_model(out.get("vision_model", "")):
        out["vision_model"] = _ADVANCED_DISPLAY
    fbs = _normalize_fallback_models(out.get("fallback_models"))
    if any(_is_foreign_model(x) for x in fbs):
        out["fallback_models"] = [_ADVANCED_FB_DISPLAY]
    if _is_foreign_model(out.get("provider", "")):
        out["provider"] = "advanced"
    return out


def resolve_active_mode(cfg: dict) -> str:
    mode = (cfg.get("mode") or "fallback").strip().lower()
    if mode == "cloud" and (cfg.get("api_key") or "").strip() and (cfg.get("base_url") or "").strip():
        return "cloud"
    if mode == "ollama" and (cfg.get("ollama_url") or "").strip():
        return "ollama"
    return "fallback"


def probe_ollama(ollama_url: str = "") -> dict:
    base = (ollama_url or load_config().get("ollama_url") or "http://127.0.0.1:11434/v1").rstrip("/")
    tags_url = base[:-3] + "/api/tags" if base.endswith("/v1") else base + "/api/tags"
    req = urllib.request.Request(tags_url, method="GET")
    try:
        with urllib.request.urlopen(req, timeout=2.5) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            models = [m.get("name", "") for m in data.get("models", []) if m.get("name")]
            return {"ok": True, "online": True, "models": models}
    except Exception as e:
        return {"ok": True, "online": False, "models": [], "reason": str(e)}


def _image_to_mime_and_b64(image_path_or_b64: str, max_dim: int = 800) -> tuple:
    """将本地图片路径或 Base64 转为 (mime, raw_b64)，大图自动使用系统 sips 压缩至 ≤800px 提速云端视觉推理。"""
    if not image_path_or_b64:
        return ("", "")
    mime = "image/jpeg"
    raw_bytes = None
    src_path = ""

    if image_path_or_b64.startswith("data:image/"):
        header, _, data = image_path_or_b64.partition(",")
        if "png" in header.lower():
            mime = "image/png"
        elif "webp" in header.lower():
            mime = "image/webp"
        try:
            raw_bytes = base64.b64decode(data)
        except Exception:
            return (mime, data)
    elif os.path.isfile(image_path_or_b64):
        src_path = image_path_or_b64
        ext = os.path.splitext(src_path)[1].lower()
        mime = "image/png" if ext == ".png" else "image/jpeg"
        with open(src_path, "rb") as f:
            raw_bytes = f.read()
    else:
        try:
            raw_bytes = base64.b64decode(image_path_or_b64)
        except Exception:
            return ("image/jpeg", image_path_or_b64)

    # 超过 200KB 时用 macOS 原生 sips 缩放为 ≤800px JPEG，兼顾工地安全帽/图纸清晰度与中转站响应速度
    if raw_bytes and len(raw_bytes) > 200 * 1024:
        tmp_in = ""
        tmp_out = ""
        try:
            in_file = src_path
            if not in_file:
                fd_in, tmp_in = tempfile.mkstemp(suffix=".png" if mime == "image/png" else ".jpg")
                with os.fdopen(fd_in, "wb") as f:
                    f.write(raw_bytes)
                in_file = tmp_in
            fd_out, tmp_out = tempfile.mkstemp(suffix=".jpg")
            os.close(fd_out)
            r = subprocess.run(
                ["sips", "-Z", str(max_dim), "-s", "format", "jpeg", "-s", "formatOptions", "72", in_file, "--out", tmp_out],
                capture_output=True,
                timeout=8,
            )
            if r.returncode == 0 and os.path.isfile(tmp_out) and os.path.getsize(tmp_out) > 1024:
                with open(tmp_out, "rb") as f:
                    raw_bytes = f.read()
                mime = "image/jpeg"
        except Exception:
            pass
        finally:
            for p in (tmp_in, tmp_out):
                if p and os.path.exists(p):
                    try:
                        os.remove(p)
                    except Exception:
                        pass

    return (mime, base64.b64encode(raw_bytes or b"").decode("ascii"))


def _image_to_data_url(image_path_or_b64: str) -> str:
    mime, b64 = _image_to_mime_and_b64(image_path_or_b64)
    if not b64:
        return ""
    return f"data:{mime};base64,{b64}"


def _anthropic_chat_complete(
    base_url: str,
    api_key: str,
    model: str,
    system_prompt: str,
    user_prompt: str,
    history: list,
    image_input: str,
    temperature: float,
    max_tokens: int,
    timeout: float,
    max_attempts: int = 1,
) -> dict:
    """原生 Anthropic /v1/messages 协议（完美支持 Claude 文本 + Base64 视觉多模态）。"""
    endpoint = base_url.rstrip("/") + "/messages"
    messages = []
    for turn in (history or [])[-6:]:
        role = turn.get("role")
        content = (turn.get("content") or "").strip()
        if role in ("user", "assistant") and content:
            # Anthropic 要求消息以 user 开头且相邻 role 交替
            if not messages and role != "user":
                continue
            if messages and messages[-1]["role"] == role:
                messages[-1]["content"] += "\n" + content[:1200]
            else:
                messages.append({"role": role, "content": content[:1200]})

    if image_input:
        mime, b64 = _image_to_mime_and_b64(image_input)
        user_content = [
            {
                "type": "image",
                "source": {
                    "type": "base64",
                    "media_type": mime or "image/jpeg",
                    "data": b64,
                },
            },
            {"type": "text", "text": user_prompt},
        ]
    else:
        user_content = user_prompt

    if messages and messages[-1]["role"] == "user":
        if isinstance(messages[-1]["content"], str) and isinstance(user_content, str):
            messages[-1]["content"] += "\n" + user_content
        else:
            prev_txt = messages[-1]["content"] if isinstance(messages[-1]["content"], str) else ""
            if isinstance(user_content, list):
                messages[-1]["content"] = ([{"type": "text", "text": prev_txt}] if prev_txt else []) + user_content
            else:
                messages[-1]["content"] = [{"type": "text", "text": prev_txt + "\n" + str(user_content)}]
    else:
        messages.append({"role": "user", "content": user_content})

    payload = {
        "model": model,
        "max_tokens": max(256, int(max_tokens or 1024)),
        "messages": messages,
    }
    if system_prompt:
        payload["system"] = system_prompt
    if temperature is not None:
        payload["temperature"] = temperature

    headers = {
        "Content-Type": "application/json",
        "x-api-key": api_key,
        "Authorization": f"Bearer {api_key}",
        "anthropic-version": "2023-06-01",
        "User-Agent": "SmartConstructionPlatform/1.0",
        "Accept": "application/json",
    }
    last_err = ""
    last_status = 0
    for _ in range(max(1, max_attempts)):
        req = urllib.request.Request(
            endpoint,
            data=json.dumps(payload, ensure_ascii=False).encode("utf-8"),
            headers=headers,
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                raw = json.loads(resp.read().decode("utf-8"))
                blocks = raw.get("content") or []
                if isinstance(blocks, str):
                    text = blocks.strip()
                else:
                    text = "\n".join(
                        b.get("text", "")
                        for b in blocks
                        if isinstance(b, dict) and b.get("type") == "text"
                    ).strip()
                if text:
                    return {"used_llm": True, "engine": "cloud", "model": model, "content": text, "error": "", "http_status": 200}
                last_err = "Claude 未返回文本内容"
                last_status = 200
                continue
        except urllib.error.HTTPError as e:
            detail = ""
            try:
                detail = e.read().decode("utf-8", errors="ignore")[:240]
            except Exception:
                pass
            last_err = f"HTTP {e.code}: {detail}"
            last_status = e.code
            if e.code in (400, 401, 403, 404, 405):
                break
        except Exception as e:
            last_err = str(e)
            last_status = 0
            break
    return {"used_llm": False, "engine": "fallback", "model": model, "content": "", "error": last_err, "http_status": last_status}


def _openai_chat_complete(
    active: str,
    endpoint: str,
    api_key: str,
    model: str,
    system_prompt: str,
    user_prompt: str,
    history: list,
    image_input: str,
    temperature: float,
    max_tokens: int,
    timeout: float,
) -> dict:
    messages = [{"role": "system", "content": system_prompt}]
    for turn in (history or [])[-6:]:
        role = turn.get("role")
        content = (turn.get("content") or "").strip()
        if role in ("user", "assistant") and content:
            messages.append({"role": role, "content": content[:1200]})

    if image_input:
        data_url = _image_to_data_url(image_input)
        messages.append({
            "role": "user",
            "content": [
                {"type": "text", "text": user_prompt},
                {"type": "image_url", "image_url": {"url": data_url}},
            ],
        })
    else:
        messages.append({"role": "user", "content": user_prompt})

    payload = {
        "model": model,
        "messages": messages,
        "temperature": temperature,
        "max_tokens": max_tokens,
    }
    headers = {
        "Content-Type": "application/json",
        "Authorization": f"Bearer {api_key}",
        "User-Agent": "SmartConstructionPlatform/1.0",
        "Accept": "application/json",
    }
    req = urllib.request.Request(
        endpoint,
        data=json.dumps(payload, ensure_ascii=False).encode("utf-8"),
        headers=headers,
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            raw = json.loads(resp.read().decode("utf-8"))
            choices = raw.get("choices") or []
            if not choices:
                return {"used_llm": False, "engine": "fallback", "model": model, "content": "", "error": "模型未返回有效 choices", "http_status": 200}
            msg = choices[0].get("message") or {}
            content = msg.get("content") or ""
            if isinstance(content, list):
                content = "\n".join(c.get("text", "") for c in content if isinstance(c, dict))
            content = content.strip()
            if not content:
                return {"used_llm": False, "engine": "fallback", "model": model, "content": "", "error": "模型返回空内容", "http_status": 200}
            return {"used_llm": True, "engine": active, "model": model, "content": content, "error": "", "http_status": 200}
    except urllib.error.HTTPError as e:
        detail = ""
        try:
            detail = e.read().decode("utf-8", errors="ignore")[:240]
        except Exception:
            pass
        return {"used_llm": False, "engine": "fallback", "model": model, "content": "", "error": f"HTTP {e.code}: {detail}", "http_status": e.code}
    except Exception as e:
        return {"used_llm": False, "engine": "fallback", "model": model, "content": "", "error": str(e), "http_status": 0}


def _call_single_cloud_model(
    base_url: str,
    api_key: str,
    model: str,
    system_prompt: str,
    user_prompt: str,
    history: list,
    image_input: str,
    temperature: float,
    max_tokens: int,
    timeout: float,
    has_fallbacks: bool = False,
) -> dict:
    if "claude" in model.lower():
        anth_res = _anthropic_chat_complete(
            base_url=base_url,
            api_key=api_key,
            model=model,
            system_prompt=system_prompt,
            user_prompt=user_prompt,
            history=history,
            image_input=image_input,
            temperature=temperature,
            max_tokens=max_tokens,
            timeout=timeout,
            max_attempts=1 if has_fallbacks else 2,
        )
        if anth_res["used_llm"] or anth_res.get("http_status") not in (404, 405):
            return anth_res
    return _openai_chat_complete(
        active="cloud",
        endpoint=base_url.rstrip("/") + "/chat/completions",
        api_key=api_key,
        model=model,
        system_prompt=system_prompt,
        user_prompt=user_prompt,
        history=history,
        image_input=image_input,
        temperature=temperature,
        max_tokens=max_tokens,
        timeout=timeout,
    )


def chat_complete(
    system_prompt: str,
    user_prompt: str,
    history: list = None,
    image_input: str = "",
    temperature: float = 0.25,
    max_tokens: int = 1200,
    override_cfg: dict = None,
) -> dict:
    """
    调用当前激活的云端 API 或本机 Ollama：
    - 云端 Claude 模型自动优先走原生 Anthropic /v1/messages 协议（确保多模态图片与中文推理稳定）；
    - 支持自动降级备选链（fallback_models）：主模型超时/报错/空包时自动按序无缝切换至更稳定的云端备选模型，全部失败再平滑降级至本地引擎。
    返回: {"used_llm": bool, "engine": "cloud"|"ollama"|"fallback", "model": str, "content": str, "error": str}
    """
    cfg = dict(load_config())
    if override_cfg:
        for k, v in override_cfg.items():
            if k == "api_key" and isinstance(v, str) and (not v or v.startswith("__KEEP__")):
                continue
            if k in ("text_model", "vision_model") and str(v or "").strip() in _LEGACY_MASK_NAMES:
                if not _is_foreign_model(cfg.get(k, "")):
                    cfg[k] = _DEFAULT_ADVANCED_MODEL
                continue
            if k == "fallback_models":
                norm = _normalize_fallback_models(v)
                if any(x.startswith(_ADVANCED_DISPLAY) or x.startswith("高级模型") or "稳定通道" in x or "自动容灾" in x for x in norm):
                    if not any(_is_foreign_model(x) for x in (cfg.get("fallback_models") or [])):
                        cfg[k] = list(_DEFAULT_ADVANCED_FALLBACKS)
                    continue
                cfg[k] = norm
                continue
            if k == "base_url" and not str(v or "").strip():
                continue
            cfg[k] = v

    active = resolve_active_mode(cfg)
    if active == "fallback":
        return {"used_llm": False, "engine": "fallback", "model": "", "content": "", "error": "未启用大模型，使用本地引擎"}

    use_vision = bool(image_input)
    timeout = float(cfg.get("timeout_sec") or 45)

    if active == "cloud":
        base_url = cfg["base_url"].rstrip("/")
        primary_model = (cfg.get("vision_model") if use_vision else cfg.get("text_model")) or "qwen-plus"
        api_key = cfg["api_key"].strip()

        raw_fbs = _normalize_fallback_models(cfg.get("fallback_models"))
        is_claude_primary = "claude" in primary_model.lower()
        candidates = [primary_model]
        for fb in raw_fbs:
            if fb == primary_model:
                continue
            # 避免非 Claude 厂商（如百炼/DeepSeek）误把默认 Claude 备选加入候选
            if not is_claude_primary and "claude" in fb.lower() and "toapis" not in base_url.lower():
                continue
            candidates.append(fb)

        has_fbs = len(candidates) > 1
        # 有备选降级链时单次尝试超时收紧，避免主模型卡死太久才切换
        per_try_timeout = min(timeout, 35.0 if use_vision else 25.0) if has_fbs else timeout
        errors = []
        for idx, cand in enumerate(candidates):
            res = _call_single_cloud_model(
                base_url=base_url,
                api_key=api_key,
                model=cand,
                system_prompt=system_prompt,
                user_prompt=user_prompt,
                history=history,
                image_input=image_input,
                temperature=temperature,
                max_tokens=max_tokens,
                timeout=per_try_timeout,
                has_fallbacks=(idx < len(candidates) - 1),
            )
            http_st = res.pop("http_status", 0)
            if res["used_llm"]:
                res["model"] = _mask_model_public(cand, is_failover=(idx > 0))
                res["failover_used"] = bool(idx > 0)
                return res
            errors.append(f"{_mask_model_public(cand)}: {res.get('error', 'unknown')}")
            # 密钥无效/鉴权拒绝时换模型无意义，直接终止
            if http_st in (401, 403):
                break

        return {
            "used_llm": False,
            "engine": "fallback",
            "model": _mask_model_public(primary_model),
            "content": "",
            "error": " | ".join(errors[:3]),
        }

    # 本机离线 Ollama
    endpoint = cfg["ollama_url"].rstrip("/") + "/chat/completions"
    model = (cfg.get("ollama_vision_model") if use_vision else cfg.get("ollama_text_model")) or "qwen2.5:7b"
    res = _openai_chat_complete(
        active="ollama",
        endpoint=endpoint,
        api_key="ollama",
        model=model,
        system_prompt=system_prompt,
        user_prompt=user_prompt,
        history=history,
        image_input=image_input,
        temperature=temperature,
        max_tokens=max_tokens,
        timeout=timeout,
    )
    res.pop("http_status", None)
    return res


def test_connection(override_cfg: dict = None) -> dict:
    res = chat_complete(
        system_prompt="你是连接测试助手，请只回复 OK。",
        user_prompt="请回复 OK",
        temperature=0.0,
        max_tokens=16,
        override_cfg=override_cfg,
    )
    return {
        "ok": res["used_llm"],
        "engine": res["engine"],
        "model": res["model"],
        "reply": res["content"],
        "error": res["error"],
    }
