import Foundation
import PDFKit
import AppKit
import CoreGraphics
import Vision
import WebKit

func jsonPrint(_ obj: Any) {
    if let data = try? JSONSerialization.data(withJSONObject: obj, options: []),
       let str = String(data: data, encoding: .utf8) {
        print(str)
    }
}

func renderPDFPageToCGImage(_ page: PDFPage, scale: CGFloat) -> CGImage? {
    let bounds = page.bounds(for: .mediaBox)
    let maxDim: CGFloat = 1800.0
    var effectiveScale = scale
    let longest = max(bounds.width, bounds.height)
    if longest * effectiveScale > maxDim {
        effectiveScale = maxDim / max(longest, 1.0)
    }
    let width = max(Int(bounds.width * effectiveScale), 1)
    let height = max(Int(bounds.height * effectiveScale), 1)
    let colorSpace = CGColorSpaceCreateDeviceRGB()
    guard let ctx = CGContext(
        data: nil,
        width: width,
        height: height,
        bitsPerComponent: 8,
        bytesPerRow: width * 4,
        space: colorSpace,
        bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
    ) else { return nil }

    ctx.setFillColor(CGColor(red: 1, green: 1, blue: 1, alpha: 1))
    ctx.fill(CGRect(x: 0, y: 0, width: width, height: height))
    ctx.scaleBy(x: effectiveScale, y: effectiveScale)
    ctx.translateBy(x: -bounds.origin.x, y: -bounds.origin.y)
    page.draw(with: .mediaBox, to: ctx)
    return ctx.makeImage()
}

func saveCGImageToPNG(_ cgImg: CGImage, outPath: String) -> Bool {
    let rep = NSBitmapImageRep(cgImage: cgImg)
    guard let pngData = rep.representation(using: .png, properties: [:]) else { return false }
    do {
        try pngData.write(to: URL(fileURLWithPath: outPath))
        return true
    } catch {
        return false
    }
}

func runExtract(pdfPath: String, maxPages: Int) {
    let url = URL(fileURLWithPath: pdfPath)
    guard let doc = PDFDocument(url: url) else {
        jsonPrint(["error": "Cannot open PDF", "path": pdfPath])
        exit(1)
    }
    let total = doc.pageCount
    let limit = min(total, maxPages)
    var pages: [[String: Any]] = []
    for i in 0..<limit {
        if let p = doc.page(at: i) {
            let txt = (p.string ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            if !txt.isEmpty {
                pages.append([
                    "page": i + 1,
                    "text": String(txt.prefix(6000))
                ])
            }
        }
    }
    jsonPrint(["page_count": total, "extracted_count": pages.count, "pages": pages])
}

func runRender(pdfPath: String, pageNum: Int, outPath: String, scale: CGFloat) {
    let url = URL(fileURLWithPath: pdfPath)
    guard let doc = PDFDocument(url: url) else {
        jsonPrint(["error": "Cannot open PDF"])
        exit(1)
    }
    let idx = max(0, min(pageNum - 1, doc.pageCount - 1))
    guard let page = doc.page(at: idx),
          let cgImg = renderPDFPageToCGImage(page, scale: scale) else {
        jsonPrint(["error": "Failed to render page"])
        exit(1)
    }
    if saveCGImageToPNG(cgImg, outPath: outPath) {
        jsonPrint(["ok": true, "page": idx + 1, "page_count": doc.pageCount, "width": cgImg.width, "height": cgImg.height, "out": outPath])
    } else {
        jsonPrint(["error": "Failed to save PNG"])
        exit(1)
    }
}

func runOCR(pdfPath: String, pageNum: Int) {
    let url = URL(fileURLWithPath: pdfPath)
    guard let doc = PDFDocument(url: url) else {
        jsonPrint(["error": "Cannot open PDF"])
        exit(1)
    }
    let idx = max(0, min(pageNum - 1, doc.pageCount - 1))
    guard let page = doc.page(at: idx) else {
        jsonPrint(["error": "Invalid page"])
        exit(1)
    }
    let embedded = (page.string ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
    guard let cgImg = renderPDFPageToCGImage(page, scale: 2.2) else {
        jsonPrint(["error": "Render failed"])
        exit(1)
    }

    var lines: [String] = []
    let request = VNRecognizeTextRequest { req, _ in
        guard let obs = req.results as? [VNRecognizedTextObservation] else { return }
        let sorted = obs.sorted { a, b in
            if abs(a.boundingBox.midY - b.boundingBox.midY) > 0.012 {
                return a.boundingBox.midY > b.boundingBox.midY
            }
            return a.boundingBox.minX < b.boundingBox.minX
        }
        for o in sorted {
            if let top = o.topCandidates(1).first {
                lines.append(top.string)
            }
        }
    }
    request.recognitionLevel = .accurate
    request.recognitionLanguages = ["zh-Hans", "en-US"]
    request.usesLanguageCorrection = true

    let handler = VNImageRequestHandler(cgImage: cgImg, options: [:])
    try? handler.perform([request])

    jsonPrint([
        "ok": true,
        "page": idx + 1,
        "page_count": doc.pageCount,
        "embedded_text": embedded,
        "vision_text": lines.joined(separator: "\n")
    ])
}

func runOCRImage(imagePath: String) {
    guard let nsImg = NSImage(contentsOfFile: imagePath),
          let cgImg = nsImg.cgImage(forProposedRect: nil, context: nil, hints: nil) else {
        jsonPrint(["error": "Cannot open image", "path": imagePath])
        exit(1)
    }
    var lines: [String] = []
    let request = VNRecognizeTextRequest { req, _ in
        guard let obs = req.results as? [VNRecognizedTextObservation] else { return }
        let sorted = obs.sorted { a, b in
            if abs(a.boundingBox.midY - b.boundingBox.midY) > 0.012 {
                return a.boundingBox.midY > b.boundingBox.midY
            }
            return a.boundingBox.minX < b.boundingBox.minX
        }
        for o in sorted {
            if let top = o.topCandidates(1).first {
                lines.append(top.string)
            }
        }
    }
    request.recognitionLevel = .accurate
    request.recognitionLanguages = ["zh-Hans", "en-US"]
    request.usesLanguageCorrection = true
    let handler = VNImageRequestHandler(cgImage: cgImg, options: [:])
    try? handler.perform([request])
    jsonPrint([
        "ok": true,
        "width": cgImg.width,
        "height": cgImg.height,
        "vision_text": lines.joined(separator: "\n")
    ])
}

// ============================================================================
// 高精度多通道施工 PPE + 安全带视觉识别引擎（Apple Vision 全身/上身/人脸融合 + 背景色抑制）
// ============================================================================

struct DetectedPerson {
    var rect: CGRect          // top-left normalized [0..1]
    var confidence: Double
    var upperOnly: Bool
    var faceRect: CGRect?     // top-left normalized [0..1]
}

struct ColorStats {
    var yellow: Double = 0
    var orange: Double = 0
    var red: Double = 0
    var blue: Double = 0      // 工业深蓝安全帽（排除浅蓝天空）
    var lime: Double = 0      // 荧光黄绿反光背心
    var harnessGreen: Double = 0 // 安全带荧光绿/墨绿织带
    var white: Double = 0
    var dark: Double = 0      // 深色头发/黑色安全带织带
    var total: Int = 1
}

struct RGBAImage {
    let width: Int
    let height: Int
    let bytes: [UInt8]

    init?(cgImg: CGImage) {
        self.width = cgImg.width
        self.height = cgImg.height
        let bpr = width * 4
        var buf = [UInt8](repeating: 0, count: height * bpr)
        let cs = CGColorSpaceCreateDeviceRGB()
        guard let ctx = CGContext(
            data: &buf,
            width: width,
            height: height,
            bitsPerComponent: 8,
            bytesPerRow: bpr,
            space: cs,
            bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
        ) else { return nil }
        ctx.draw(cgImg, in: CGRect(x: 0, y: 0, width: width, height: height))
        self.bytes = buf
    }

    func sampleStats(normRect r: CGRect) -> ColorStats {
        let sx0 = max(0, min(width - 1, Int(r.minX * CGFloat(width))))
        let sx1 = max(sx0 + 1, min(width, Int(r.maxX * CGFloat(width))))
        let sy0 = max(0, min(height - 1, Int(r.minY * CGFloat(height))))
        let sy1 = max(sy0 + 1, min(height, Int(r.maxY * CGFloat(height))))
        let stepX = max(1, (sx1 - sx0) / 36)
        let stepY = max(1, (sy1 - sy0) / 36)

        var cY = 0, cO = 0, cR = 0, cB = 0, cL = 0, cG = 0, cW = 0, cD = 0, tot = 0
        var y = sy0
        while y < sy1 {
            var x = sx0
            while x < sx1 {
                let off = (y * width + x) * 4
                let rv = Double(bytes[off]) / 255.0
                let gv = Double(bytes[off + 1]) / 255.0
                let bv = Double(bytes[off + 2]) / 255.0
                let mx = max(rv, max(gv, bv))
                let mn = min(rv, min(gv, bv))
                let d = mx - mn
                let sat = mx > 0 ? d / mx : 0
                var hue: Double = 0
                if d > 0.001 {
                    if mx == rv { hue = 60.0 * (((gv - bv) / d).truncatingRemainder(dividingBy: 6.0)) }
                    else if mx == gv { hue = 60.0 * (((bv - rv) / d) + 2.0) }
                    else { hue = 60.0 * (((rv - gv) / d) + 4.0) }
                    if hue < 0 { hue += 360.0 }
                }

                if mx < 0.28 && sat < 0.55 {
                    cD += 1
                } else if sat > 0.36 && mx > 0.36 {
                    if hue >= 43 && hue <= 72 && sat > 0.46 && mx > 0.50 { cY += 1 }
                    else if hue > 72 && hue <= 96 && mx > 0.48 { cL += 1 }
                    // 严格区分高饱和工程橙色安全帽 vs 暖光下裸露肤色/木梯色（防止 U2 肤色误判橙帽）
                    else if hue >= 12 && hue < 43 && sat > 0.62 && mx > 0.56 { cO += 1 }
                    else if (hue < 12 || hue >= 342) && sat > 0.45 && mx > 0.36 { cR += 1 }
                    // 放开亮宝蓝安全帽亮度上限（工程蓝帽 mx 常达 0.85~0.98，靠高饱和度 sat>0.56 即可与浅蓝天空区分）
                    else if hue >= 198 && hue <= 245 && sat > 0.56 && mx > 0.34 { cB += 1 }
                    else if hue > 96 && hue <= 168 && sat > 0.28 && mx > 0.22 { cG += 1 }
                } else if sat < 0.11 && mx > 0.88 {
                    cW += 1
                }

                tot += 1
                x += stepX
            }
            y += stepY
        }

        let denom = Double(max(tot, 1))
        return ColorStats(
            yellow: Double(cY) / denom,
            orange: Double(cO) / denom,
            red: Double(cR) / denom,
            blue: Double(cB) / denom,
            lime: Double(cL) / denom,
            harnessGreen: Double(cG) / denom,
            white: Double(cW) / denom,
            dark: Double(cD) / denom,
            total: max(tot, 1)
        )
    }
}

func visionBoxToTopLeft(_ bb: CGRect, tileNorm: CGRect) -> CGRect {
    let tlLocal = CGRect(x: bb.origin.x, y: 1.0 - bb.origin.y - bb.height, width: bb.width, height: bb.height)
    return CGRect(
        x: tileNorm.minX + tlLocal.minX * tileNorm.width,
        y: tileNorm.minY + tlLocal.minY * tileNorm.height,
        width: tlLocal.width * tileNorm.width,
        height: tlLocal.height * tileNorm.height
    )
}

func detectOnCrop(cgImg: CGImage, tileNorm: CGRect) -> (humans: [DetectedPerson], faces: [(CGRect, Double)]) {
    let W = CGFloat(cgImg.width), H = CGFloat(cgImg.height)
    let cropPx = CGRect(
        x: (tileNorm.minX * W).rounded(),
        y: (tileNorm.minY * H).rounded(),
        width: (tileNorm.width * W).rounded(),
        height: (tileNorm.height * H).rounded()
    )
    let targetImg: CGImage
    if tileNorm.width >= 0.99 && tileNorm.height >= 0.99 {
        targetImg = cgImg
    } else if let sub = cgImg.cropping(to: cropPx) {
        targetImg = sub
    } else {
        return ([], [])
    }

    var humans: [DetectedPerson] = []
    var faces: [(CGRect, Double)] = []

    let reqFull = VNDetectHumanRectanglesRequest()
    reqFull.upperBodyOnly = false
    let reqUpper = VNDetectHumanRectanglesRequest()
    reqUpper.upperBodyOnly = true
    let reqFace = VNDetectFaceRectanglesRequest()

    let handler = VNImageRequestHandler(cgImage: targetImg, options: [:])
    try? handler.perform([reqFull, reqUpper, reqFace])

    for obs in (reqFull.results ?? []) {
        let r = visionBoxToTopLeft(obs.boundingBox, tileNorm: tileNorm)
        humans.append(DetectedPerson(rect: r, confidence: Double(obs.confidence), upperOnly: false, faceRect: nil))
    }
    for obs in (reqUpper.results ?? []) {
        let r = visionBoxToTopLeft(obs.boundingBox, tileNorm: tileNorm)
        humans.append(DetectedPerson(rect: r, confidence: Double(obs.confidence), upperOnly: true, faceRect: nil))
    }
    for obs in (reqFace.results ?? []) {
        let r = visionBoxToTopLeft(obs.boundingBox, tileNorm: tileNorm)
        faces.append((r, Double(obs.confidence)))
    }
    return (humans, faces)
}

func boxesSamePerson(_ a: CGRect, _ b: CGRect) -> Bool {
    let inter = a.intersection(b)
    if !inter.isNull && !inter.isEmpty {
        let minArea = max(1e-6, min(a.width * a.height, b.width * b.height))
        let unionArea = max(1e-6, a.width * a.height + b.width * b.height - inter.width * inter.height)
        if (inter.width * inter.height) / unionArea > 0.35 { return true }
        let xOv = inter.width / max(1e-6, min(a.width, b.width))
        let yOv = inter.height / max(1e-6, min(a.height, b.height))
        if xOv > 0.50 && yOv > 0.30 { return true }
        if (inter.width * inter.height) / minArea > 0.55 { return true }
    }
    let dx = abs(a.midX - b.midX)
    let dyTop = abs(a.minY - b.minY)
    if dx < 0.45 * max(a.width, b.width) && dyTop < 0.08 {
        return true
    }
    return false
}

func runDetectPPE(imagePath: String, checkHarness: Bool, debugMode: Bool = false) {
    guard let nsImg = NSImage(contentsOfFile: imagePath),
          let cgImg = nsImg.cgImage(forProposedRect: nil, context: nil, hints: nil),
          let rgba = RGBAImage(cgImg: cgImg) else {
        jsonPrint(["error": "Cannot load image", "path": imagePath])
        exit(1)
    }

    // 1. 多通道检出：全图 + 宽屏高分辨率左右重叠分块（彻底解决远距/护栏遮挡工人漏检）
    var rawHumans: [DetectedPerson] = []
    var rawFaces: [(CGRect, Double)] = []

    let tiles: [CGRect] = cgImg.width >= 720
        ? [
            CGRect(x: 0.0, y: 0.0, width: 1.0, height: 1.0),
            CGRect(x: 0.0, y: 0.0, width: 0.58, height: 1.0),
            CGRect(x: 0.22, y: 0.0, width: 0.56, height: 1.0),
            CGRect(x: 0.42, y: 0.0, width: 0.58, height: 1.0),
          ]
        : [CGRect(x: 0.0, y: 0.0, width: 1.0, height: 1.0)]

    for t in tiles {
        let (hs, fs) = detectOnCrop(cgImg: cgImg, tileNorm: t)
        rawHumans.append(contentsOf: hs)
        rawFaces.append(contentsOf: fs)
    }

    // 去重人脸
    var mergedFaces: [(CGRect, Double)] = []
    for f in rawFaces.sorted(by: { $0.1 > $1.1 }) {
        if f.0.width < 0.010 || f.0.height < 0.014 { continue }
        if !mergedFaces.contains(where: { boxesSamePerson($0.0, f.0) }) {
            mergedFaces.append(f)
        }
    }

    // 优先保留完整全身框，再合并上身框与高置信度分块检出
    let sortedHumans = rawHumans
        .filter { $0.confidence >= 0.45 && $0.rect.width >= 0.024 && $0.rect.height >= 0.11 }
        .sorted { a, b in
            if a.upperOnly != b.upperOnly { return !a.upperOnly }
            return (a.rect.height * a.confidence) > (b.rect.height * b.confidence)
        }

    var merged: [DetectedPerson] = []
    for cand in sortedHumans {
        if let idx = merged.firstIndex(where: { boxesSamePerson($0.rect, cand.rect) }) {
            // 如果已有框是上身，但新框更大更完整，扩展包络；否则仅提升置信度
            if merged[idx].upperOnly && !cand.upperOnly {
                merged[idx] = cand
            } else {
                merged[idx].confidence = max(merged[idx].confidence, cand.confidence)
            }
        } else {
            merged.append(cand)
        }
    }

    // 绑定人脸到对应人体框；若有明显未框到的人脸，补充合成人体框
    for (fr, fconf) in mergedFaces {
        var matched = false
        for i in 0..<merged.count {
            let expanded = merged[i].rect.insetBy(dx: -merged[i].rect.width * 0.18, dy: -merged[i].rect.height * 0.10)
            if expanded.contains(CGPoint(x: fr.midX, y: fr.midY)) && fr.minY <= merged[i].rect.minY + merged[i].rect.height * 0.32 {
                if merged[i].faceRect == nil {
                    merged[i].faceRect = fr
                }
                matched = true
                break
            }
        }
        if !matched && fconf >= 0.65 && fr.height >= 0.022 {
            let synthW = min(0.22, max(0.045, fr.width * 3.1))
            let synthH = min(0.45, max(0.16, fr.height * 5.2))
            let sx = max(0.0, min(1.0 - synthW, fr.midX - synthW * 0.5))
            let sy = max(0.0, fr.minY - fr.height * 0.55)
            let synthRect = CGRect(x: sx, y: sy, width: synthW, height: min(1.0 - sy, synthH))
            if !merged.contains(where: { boxesSamePerson($0.rect, synthRect) }) {
                merged.append(DetectedPerson(rect: synthRect, confidence: min(0.82, fconf), upperOnly: true, faceRect: fr))
            }
        }
    }

    // 过滤极远景无关背景小人（保留主目标高度 >= 最大人物高度的 38% 且高度 >= 0.14）
    let maxH = merged.map { $0.rect.height }.max() ?? 0.0
    if maxH > 0.25 {
        merged = merged.filter { $0.rect.height >= max(0.13, maxH * 0.36) }
    }

    // 按画面从左到右排序，保证人员 #1 = 左边，#2 = 右边
    merged.sort { $0.rect.minX < $1.rect.minX }

    var detections: [[String: Any]] = []
    for (idx, p) in merged.enumerated() {
        let bb = p.rect

        // 2. 精确头部帽顶 ROI（有人脸时精准锁定额头正上方，彻底屏蔽天空/黄色吊车背景干扰）
        let crownRect: CGRect
        if let fr = p.faceRect {
            let cw = fr.width * 0.82
            let cx = fr.midX - cw * 0.5
            let cy0 = max(0.0, fr.minY - fr.height * 0.62)
            let cy1 = min(1.0, fr.minY + fr.height * 0.08)
            crownRect = CGRect(x: max(0, cx), y: cy0, width: min(1 - max(0, cx), cw), height: max(0.006, cy1 - cy0))
        } else {
            let y1Frac: CGFloat = p.upperOnly ? 0.22 : 0.13
            crownRect = CGRect(
                x: bb.minX + bb.width * 0.31,
                y: bb.minY + bb.height * 0.01,
                width: bb.width * 0.38,
                height: bb.height * (y1Frac - 0.01)
            )
        }

        // 头部两侧紧邻背景条带（用于扣除天空蓝/白云/吊车黄背景色污染）
        let bgL = CGRect(x: max(0.0, crownRect.minX - crownRect.width * 1.1), y: crownRect.minY, width: crownRect.width * 0.75, height: crownRect.height)
        let bgR = CGRect(x: min(0.98, crownRect.maxX + crownRect.width * 0.35), y: crownRect.minY, width: crownRect.width * 0.75, height: crownRect.height)
        let crown = rgba.sampleStats(normRect: crownRect)
        let sBgL = rgba.sampleStats(normRect: bgL)
        let sBgR = rgba.sampleStats(normRect: bgR)
        let bgY = (sBgL.yellow + sBgR.yellow) * 0.5
        let bgO = (sBgL.orange + sBgR.orange) * 0.5
        let bgR_ = (sBgL.red + sBgR.red) * 0.5
        let bgB = (sBgL.blue + sBgR.blue) * 0.5
        let bgW = (sBgL.white + sBgR.white) * 0.5

        let netY = max(0.0, crown.yellow + crown.lime * 0.6 - 0.85 * bgY)
        let netO = max(0.0, crown.orange - 0.85 * bgO)
        let netR = max(0.0, crown.red - 0.85 * bgR_)
        let netB = max(0.0, crown.blue - 0.85 * bgB)
        let netW = max(0.0, crown.white - 0.90 * bgW)

        let chromPairs: [(String, Double)] = [
            ("黄色安全帽", netY),
            ("橙色安全帽", netO),
            ("红色安全帽", netR),
            ("蓝色安全帽", netB),
        ]
        let bestChrom = chromPairs.max(by: { $0.1 < $1.1 })!

        var hasHelmet = false
        var helmetColor = "未检出"
        if bestChrom.1 > 0.14 && crown.dark < 0.48 {
            hasHelmet = true
            helmetColor = bestChrom.0
        } else if netW > 0.28 && crown.dark < 0.15 {
            hasHelmet = true
            helmetColor = "白色安全帽"
        }

        // 3. 反光背心 ROI（覆盖站立与蹲姿/侧身躯干核心区）
        let torsoY0: CGFloat = p.upperOnly ? 0.30 : 0.22
        let torsoY1: CGFloat = p.upperOnly ? 0.88 : 0.60
        let torsoRect = CGRect(
            x: bb.minX + bb.width * 0.12,
            y: bb.minY + bb.height * torsoY0,
            width: bb.width * 0.76,
            height: bb.height * (torsoY1 - torsoY0)
        )
        let torso = rgba.sampleStats(normRect: torsoRect)
        let vestRaw = torso.orange + torso.yellow + torso.lime
        let hasVest = vestRaw > 0.10

        // 4. 高处/临边安全带（五点式织带/胸腰扣带/腿带/安全挂绳）检测
        var hasHarness: Bool? = nil
        var harnessScore: Double = 0.0
        if checkHarness {
            if !hasHelmet && !hasVest {
                hasHarness = false
            } else {
                // 检测反光衣表面的黑色/绿黄五点式肩带、腰带与大腿环扣，以及挂在护栏/生命绳上的斜向安全绳
                let chestCore = CGRect(
                    x: bb.minX + bb.width * 0.24,
                    y: bb.minY + bb.height * (p.upperOnly ? 0.36 : 0.26),
                    width: bb.width * 0.52,
                    height: bb.height * (p.upperOnly ? 0.48 : 0.34)
                )
                let pelvisRect = CGRect(
                    x: bb.minX + bb.width * 0.18,
                    y: bb.minY + bb.height * (p.upperOnly ? 0.68 : 0.50),
                    width: bb.width * 0.64,
                    height: bb.height * (p.upperOnly ? 0.30 : 0.30)
                )
                let chest = rgba.sampleStats(normRect: chestCore)
                let pelvis = rgba.sampleStats(normRect: pelvisRect)
                let chestHiVis = chest.orange + chest.yellow + chest.lime
                // 五点式安全带特征：
                // (a) 橙/黄背心表面同时存在两条对称暗色/绿色织带竖向切割（chestHiVis 与 chest.dark/harnessGreen 共存）
                // (b) 骨盆/大腿区可见绿色/荧光绿安全带环扣（普通纯深蓝工装裤不含此色）
                let darkOverVest = (chestHiVis > 0.15 && chest.dark > 0.14) ? chest.dark : 0.0
                let greenWebbing = chest.harnessGreen + pelvis.harnessGreen + pelvis.lime * 0.7
                harnessScore = darkOverVest * 0.9 + greenWebbing * 3.0
                hasHarness = (greenWebbing >= 0.012 && (chestHiVis > 0.15 || darkOverVest > 0.12)) || harnessScore >= 0.22
            }
        }

        // 5. 综合状态判定与精准中文描述
        var missing: [String] = []
        if !hasHelmet { missing.append("未戴安全帽") }
        if !hasVest { missing.append("未穿反光背心") }
        if let hh = hasHarness, !hh { missing.append("高处未系安全带") }

        let state: String
        let desc: String
        if missing.isEmpty {
            state = "SAFE"
            desc = (hasHarness == true)
                ? "佩戴\(helmetColor) + 反光背心 + 已系安全带"
                : "佩戴\(helmetColor) + 反光背心"
        } else {
            let wornParts: [String] = [
                hasHelmet ? "已戴\(helmetColor)" : nil,
                hasVest ? "已穿反光背心" : nil,
            ].compactMap { $0 }
            // 未戴安全帽或高处未系安全带，或多项缺失 -> UNSAFE 高危违章；仅缺反光衣 -> PARTIAL
            if !hasHelmet || (hasHarness == false) || missing.count >= 2 {
                state = "UNSAFE"
            } else {
                state = "PARTIAL"
            }
            if wornParts.isEmpty {
                desc = missing.joined(separator: "、")
            } else {
                desc = "\(wornParts.joined(separator: "+"))，但\(missing.joined(separator: "、"))"
            }
        }

        var item: [String: Any] = [
            "id": idx + 1,
            "x": round(Double(bb.origin.x) * 1000) / 1000,
            "y": round(Double(bb.origin.y) * 1000) / 1000,
            "w": round(Double(bb.width) * 1000) / 1000,
            "h": round(Double(bb.height) * 1000) / 1000,
            "confidence": round(p.confidence * 100) / 100,
            "helmet": hasHelmet,
            "helmet_color": helmetColor,
            "vest": hasVest,
            "harness_checked": checkHarness,
            "state": state,
            "label": desc,
        ]
        if let hh = hasHarness {
            item["harness"] = hh
        }
        if debugMode {
            item["_dbg"] = [
                "upperOnly": p.upperOnly,
                "hasFace": p.faceRect != nil,
                "netY": round(netY * 1000) / 1000,
                "netO": round(netO * 1000) / 1000,
                "netR": round(netR * 1000) / 1000,
                "netB": round(netB * 1000) / 1000,
                "netW": round(netW * 1000) / 1000,
                "crownDark": round(crown.dark * 1000) / 1000,
                "vestRaw": round(vestRaw * 1000) / 1000,
                "harnessScore": round(harnessScore * 1000) / 1000,
            ]
        }
        detections.append(item)
    }

    jsonPrint([
        "ok": true,
        "engine": checkHarness
            ? "Apple Vision 多通道人体/人脸融合 + PPE/安全带检测引擎"
            : "Apple Vision 多通道人体/人脸融合 + PPE 防误判检测引擎",
        "width": cgImg.width,
        "height": cgImg.height,
        "count": detections.count,
        "harness_checked": checkHarness,
        "detections": detections,
    ])
}

class HTMLPDFLoader: NSObject, WKNavigationDelegate {
    var finished = false
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        finished = true
    }
    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        finished = true
    }
}

func paginatePDFToA4(rawPDFData: Data, outPath: String) -> (Bool, Int) {
    guard let provider = CGDataProvider(data: rawPDFData as CFData),
          let srcDoc = CGPDFDocument(provider),
          let srcPage = srcDoc.page(at: 1) else {
        return (false, 0)
    }
    let srcBox = srcPage.getBoxRect(.mediaBox)
    let pageW: CGFloat = 595.28
    let pageH: CGFloat = 841.89
    let marginV: CGFloat = 28.0
    let usableH = pageH - marginV * 2.0
    let scale = pageW / max(1.0, srcBox.width)
    let scaledTotalH = srcBox.height * scale
    let totalPages = scaledTotalH <= (pageH + 12.0) ? 1 : max(1, Int(ceil((scaledTotalH - 40.0) / usableH)))

    var mediaBox = CGRect(x: 0, y: 0, width: pageW, height: pageH)
    guard let outURL = URL(fileURLWithPath: outPath) as CFURL?,
          let pdfCtx = CGContext(outURL, mediaBox: &mediaBox, nil) else {
        return (false, 0)
    }

    for p in 0..<totalPages {
        pdfCtx.beginPDFPage(nil)
        pdfCtx.setFillColor(CGColor(red: 1, green: 1, blue: 1, alpha: 1))
        pdfCtx.fill(mediaBox)

        let clipRect = CGRect(x: 0, y: marginV, width: pageW, height: usableH)
        pdfCtx.saveGState()
        pdfCtx.clip(to: clipRect)
        // CoreGraphics PDF 原点在左下角：第 0 页显示最顶部，第 p 页向上平移 p * usableH
        let dy = (marginV + usableH) - scaledTotalH + CGFloat(p) * usableH
        pdfCtx.translateBy(x: 0, y: dy)
        pdfCtx.scaleBy(x: scale, y: scale)
        pdfCtx.drawPDFPage(srcPage)
        pdfCtx.restoreGState()
        pdfCtx.endPDFPage()
    }
    pdfCtx.closePDF()
    return (true, totalPages)
}

func runHTMLToPDF(htmlPath: String, outPath: String) {
    guard let htmlStr = try? String(contentsOfFile: htmlPath, encoding: .utf8) else {
        jsonPrint(["error": "Cannot read HTML file", "path": htmlPath])
        exit(1)
    }
    let app = NSApplication.shared
    app.setActivationPolicy(.prohibited)

    let wv = WKWebView(frame: NSRect(x: 0, y: 0, width: 794, height: 600))
    let loader = HTMLPDFLoader()
    wv.navigationDelegate = loader
    wv.loadHTMLString(htmlStr, baseURL: URL(fileURLWithPath: htmlPath).deletingLastPathComponent())

    let deadline = Date().addingTimeInterval(8.0)
    while !loader.finished && Date() < deadline {
        RunLoop.current.run(mode: .default, before: Date().addingTimeInterval(0.04))
    }
    RunLoop.current.run(until: Date().addingTimeInterval(0.18))

    var contentH: CGFloat = 960
    var jsDone = false
    wv.evaluateJavaScript("Math.max(document.body.scrollHeight, document.documentElement.scrollHeight)") { res, _ in
        if let n = res as? NSNumber {
            contentH = max(560, CGFloat(truncating: n) + 16)
        }
        jsDone = true
    }
    while !jsDone && Date() < deadline {
        RunLoop.current.run(mode: .default, before: Date().addingTimeInterval(0.03))
    }

    wv.frame = NSRect(x: 0, y: 0, width: 794, height: contentH)
    RunLoop.current.run(until: Date().addingTimeInterval(0.12))

    var pdfData: Data? = nil
    var pdfErr: String = ""
    var pdfDone = false
    let cfg = WKPDFConfiguration()
    cfg.rect = CGRect(x: 0, y: 0, width: 794, height: contentH)
    wv.createPDF(configuration: cfg) { res in
        switch res {
        case .success(let d):
            pdfData = d
        case .failure(let e):
            pdfErr = e.localizedDescription
        }
        pdfDone = true
    }
    while !pdfDone && Date() < deadline {
        RunLoop.current.run(mode: .default, before: Date().addingTimeInterval(0.04))
    }

    guard let rawData = pdfData else {
        jsonPrint(["error": "WKWebView PDF failed", "detail": pdfErr])
        exit(1)
    }

    let (ok, pages) = paginatePDFToA4(rawPDFData: rawData, outPath: outPath)
    if ok {
        jsonPrint(["ok": true, "out": outPath, "page_count": pages])
    } else {
        do {
            try rawData.write(to: URL(fileURLWithPath: outPath))
            jsonPrint(["ok": true, "out": outPath, "page_count": 1])
        } catch {
            jsonPrint(["error": "Write PDF failed"])
            exit(1)
        }
    }
}

let args = CommandLine.arguments
if args.count < 3 {
    jsonPrint(["error": "Usage: pdf_engine <extract|render|ocr|detect-ppe> <path> ..."])
    exit(1)
}

switch args[1] {
case "extract":
    let maxP = args.count >= 4 ? (Int(args[3]) ?? 30) : 30
    runExtract(pdfPath: args[2], maxPages: maxP)
case "render":
    let p = args.count >= 4 ? (Int(args[3]) ?? 1) : 1
    let out = args.count >= 5 ? args[4] : "/tmp/out.png"
    let sc = args.count >= 6 ? CGFloat(Double(args[5]) ?? 1.8) : 1.8
    runRender(pdfPath: args[2], pageNum: p, outPath: out, scale: sc)
case "ocr":
    let p = args.count >= 4 ? (Int(args[3]) ?? 1) : 1
    runOCR(pdfPath: args[2], pageNum: p)
case "ocr-image":
    runOCRImage(imagePath: args[2])
case "html-to-pdf":
    let outP = args.count >= 4 ? args[3] : "/tmp/out_a4.pdf"
    runHTMLToPDF(htmlPath: args[2], outPath: outP)
case "detect-ppe":
    let extra = Set(args.dropFirst(3))
    let checkHarness = extra.contains("--harness") || extra.contains("check-harness")
    let dbg = extra.contains("--debug")
    runDetectPPE(imagePath: args[2], checkHarness: checkHarness, debugMode: dbg)
default:
    jsonPrint(["error": "Unknown command"])
    exit(1)
}
