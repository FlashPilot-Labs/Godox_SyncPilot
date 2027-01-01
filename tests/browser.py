"""Exercise the local HTML as delivered. Downloads are read and discarded."""
import argparse
import hashlib
import io
import json
from pathlib import Path
from zipfile import ZipFile

from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
SAMPLES = ("X3_S_V1.25.bin", "iT30Pro_S_V1.07.bin", "AD300ProII_通用_V1.05.bin")
if not __debug__:
    raise SystemExit("Run with Python assertions enabled")


def payload(name, buf):
    return dict(name=name, mimeType="application/octet-stream", buffer=buf)


def download(page, button):
    with page.expect_download() as event:
        page.locator(button).click()
    item = event.value
    try:
        return item.suggested_filename, item.path().read_bytes()
    finally:
        item.delete()


def export(page):
    page.locator("#generate").click()
    expect(page.locator("#download")).to_be_disabled()
    page.locator("#confirm").check()
    result = download(page, "#download")
    expect(page.locator("#modal")).not_to_be_visible()
    return result


def upload(page, files):
    page.locator("#choose").set_input_files([payload(name, buf) for name, buf in files.items()])
    expect(page.locator("#drop")).to_be_enabled()
    expect(page.locator(".frow")).to_have_count(len(files))


def layout(page):
    for width in (1366, 920, 768, 641, 480, 390, 360, 320):
        page.set_viewport_size(dict(width=width, height=820))
        for _ in range(2):
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"), width
            assert page.locator("#summary").evaluate("(e)=>e.scrollWidth<=e.clientWidth"), width
            assert page.locator("#summary").evaluate("(e)=>e.getBoundingClientRect().bottom+scrollY<820"), width
            assert page.locator(".monitor").evaluate("(e)=>e.scrollWidth<=e.clientWidth"), width
            assert page.locator(".risk").evaluate("(e)=>e.scrollWidth<=e.clientWidth"), width
            assert page.locator(".navlinks button").evaluate_all(
                "(buttons)=>buttons.every(b=>b.offsetHeight<=38 && b.getBoundingClientRect().right<=innerWidth)"
            ), width
            assert page.locator("#files").evaluate("(e)=>e.scrollWidth<=e.clientWidth"), width
            page.locator("#lang").click()
    page.set_viewport_size(dict(width=1366, height=900))


def check_theme(page):
    root, switch = page.locator("html"), page.locator("#theme")
    page.emulate_media(color_scheme="dark")
    page.reload()
    expect(root).to_have_attribute("data-theme", "dark")
    expect(switch).to_have_attribute("aria-label", "切换到浅色模式")
    switch.click()
    expect(root).to_have_attribute("data-theme", "light")
    page.reload()
    expect(root).to_have_attribute("data-theme", "light")
    expect(switch).to_have_attribute("aria-pressed", "false")
    page.click("#lang")
    expect(switch).to_have_attribute("aria-label", "Switch to dark mode")
    page.click("#lang")
    print("PASS system theme, manual override, persistence and bilingual switch")


def check_conflict_labels(page):
    el = page.locator
    el("#k").fill("50024")
    page.click('[data-tab="0"]')
    expect(el(".metric b").first).to_have_text("完全相同")
    el("#k").fill("59476")
    expect(el(".gaps")).to_be_hidden()
    el(".guide-fold summary").click()
    expect(el(".gaps")).to_be_visible()
    expect(el(".gaps tbody th")).to_have_text(["完全相同", "相差 1 位", "相差 2 位", "相差 ≥ 3 位"])
    expect(el(".gaps tbody td:nth-child(2)")).to_have_text(["16 / 16", "15 / 16", "14 / 16", "≤ 13 / 16"])
    el("#id1").fill("4")
    expect(el(".metric small").first).to_contain_text("2 个并列")
    expect(el(".metric b").first).to_have_text("相差 4 位")
    el("#id1").fill("7")
    expect(el(".metric small").first).to_contain_text("3 个并列")
    expect(el(".metric b").first).to_have_text("相差 3 位")
    el("#id1").fill("22")
    expect(el(".metric b")).to_have_text(["相差 1 位", "相差 2 位"])
    el("#id1").fill("16")
    expect(el("#currentId")).to_have_text("ID 16")
    expect(el(".metric b").last).to_have_text("相差 1 位")
    expect(el("#summary .reading b")).to_have_text("1")
    expect(el("#summary")).to_contain_text("ID 16")
    expect(el("#summary")).to_contain_text("本方案 ID 40")
    expect(el("#tabs .attention")).to_contain_text("ID 16")
    page.click('[data-tab="0"]')
    expect(el("#currentId")).to_have_text("ID 01")
    expect(el(".metric b")).to_have_text(["相差 4 位", "相差 5 位"])
    expect(el(".delta-pill")).to_have_text("8 / 16 位变化")
    expect(el("#preview")).to_be_hidden()
    page.click("#details summary")
    expect(el("#preview")).to_be_visible()
    expect(el(".bits-wrap .diff")).to_have_count(8)
    expect(el(".metric small").first).to_contain_text("ID 46")
    expect(el(".metric small").last).to_contain_text("5 个并列 · ID 07、ID 18、ID 40、ID 52、ID 55")
    expect(el("#summary")).to_contain_text("ID 16")
    expect(el("#summary .reading b")).to_have_text("1")
    expect(el("#risk .warn-msg")).to_contain_text("ID 16")
    page.click("#compare")
    expect(el(".comparison tr:first-child td").first).to_have_text("59476")
    expect(el(".comparison tr:nth-child(2) td").first).to_have_text("1 / 2")
    expect(el(".comparison tr:nth-child(3) td").first).to_have_text("1 位")
    expect(el(".comparison tr:last-child td span").first).to_have_text("1 位")
    expect(el(".comparison tr:last-child td small").first).to_have_text("3 / 1")
    pairs = el(".comparison tr:last-child td small").all_text_contents()
    assert len(set(pairs)) == 3, pairs
    page.click("#close")
    expect(el("#risk")).not_to_contain_text("全表统计")
    page.click("#all")
    expect(el("#body")).to_contain_text("35 个 ID 的最小位差为 1")
    expect(el("#body")).to_contain_text("17 对 ID 相差 1 位")
    el("#riskOnly").check()
    expect(el("#rows tbody tr")).to_have_count(47)
    expect(el("#rows tr.flash td:first-child")).to_have_text("16")
    page.click("#close")
    page.click('[data-idx="1"][data-move="0"]')
    expect(el(".preferred")).to_contain_text("1 个常用 ID 的两项位差均 ≥ 2 位")
    expect(el(".risktext")).to_have_count(0)
    page.click("#lang")
    expect(el("#currentId")).to_have_text("ID 01")
    el(".guide-fold summary").click()
    expect(el(".gaps")).to_be_visible()
    expect(el(".gaps tbody th")).to_have_text(["Identical", "1 bit", "2 bits", "3+ bits"])
    expect(el(".metric b")).to_have_text(["4 bits apart", "5 bits apart"])
    page.click("#lang")
    page.click("#add")
    expect(el("#currentId")).to_be_hidden()
    el("#id1").fill("25")
    print("PASS selected ID, ties, bit difference guide, preferred warnings and separate ID table")


def check_compare(page, old, alt):
    el = page.locator
    page.click("#compare")
    expect(el(".comparison thead th")).to_have_text(["方案", "当前", "上一个", "备选 A"])
    values = el(".comparison tbody tr:first-child td").all_text_contents()
    assert len(set(values)) == 3 and values[:2] == [str(alt), str(old)]
    page.set_viewport_size(dict(width=320, height=740))
    assert el("#modal").evaluate("e=>e.scrollWidth<=e.clientWidth")
    page.click('[data-pick="1"]')
    expect(el("#modal")).to_be_hidden()
    expect(el('[data-mode="manual"]')).to_have_attribute("aria-pressed", "true")
    expect(el("#k")).to_have_value(str(old))
    page.click("#add")
    expect(el("#idError")).to_be_hidden()
    expect(el("#compare")).to_be_disabled()
    expect(el("#saveCurrent")).to_be_disabled()
    el("#id1").fill("25")
    expect(el("#k")).to_have_value(str(old))
    _, preset = download(page, "#saveCurrent")
    assert json.loads(preset) == dict(syncpilot=1, k=old, ids=[1, 25])
    el("#k").fill("59476")
    page.click('[data-mode="restore"]')
    for selector in ("#overview", "#compare", "#saveCurrent", "#idSection", "#all", "#details"):
        expect(el(selector)).to_be_hidden()
    expect(el("#dropTitle")).to_contain_text("SyncPilot 生成")
    expect(el("#generate")).to_contain_text("还原文件")
    for _ in range(2):
        page.click("#lang")
        assert page.evaluate("document.documentElement.scrollWidth<=document.documentElement.clientWidth")
    page.click('[data-mode="manual"]')
    expect(el("#k")).to_have_value("59476")
    expect(el("#dropTitle")).to_contain_text("原厂")
    page.click("#lang")
    page.click("#compare")
    expect(el("#subject")).to_have_text("Compare presets")
    expect(el(".comparison thead th")).to_have_text(["Preset", "Current", "Option A", "Option B"])
    assert el("#modal").evaluate("e=>e.scrollWidth<=e.clientWidth")
    page.click("#close")
    page.click("#lang")
    page.click('[data-idx="1"][data-move="0"]')
    page.click('[data-mode="auto"]')
    expect(el("#k")).to_have_value(str(alt))
    page.set_viewport_size(dict(width=1366, height=900))
    print("PASS previous choice, comparison selection, fixed K, direct preset save and restore isolation")


def exercise(page, stock):
    click = page.click
    el = page.locator
    expect(el("#generate")).to_be_disabled()
    expect(el("#number")).to_have_text("79")
    assert page.evaluate("window.isSecureContext && !!window.crypto.subtle")
    check_theme(page)
    click("#license")
    assert el("#body pre").text_content() == (ROOT / "LICENSE").read_text(encoding="utf8")
    expect(el("#body")).to_contain_text("Ha.")
    click("#close")
    layout(page)
    click("#devices")
    expect(el("#matches tbody tr")).to_have_count(79)
    el("#filter").fill("X3-S")
    expect(el("#matches tbody tr")).to_have_count(1)
    expect(el("#matches")).to_contain_text("V1.25")
    el("#filter").fill("AD300ProII V1.05")
    expect(el("#matches tbody tr")).to_have_count(1)
    expect(el("#matches")).to_contain_text("AD300ProII 通用 V1.05")
    el("#filter").fill("AD300ProII V1.25")
    expect(el("#matches")).to_have_text("无匹配的版本")
    click("#close")
    click("#guide")
    expect(el("#body")).to_contain_text("30/32")
    click("#close")

    value = lambda: el("#k").input_value()
    old = int(value())
    click("#another")
    alt = int(value())
    assert alt//2 != old//2
    check_compare(page, old, alt)
    click("#add")
    expect(el("#idError")).to_be_hidden()
    expect(el("#error")).to_be_hidden()
    el("#id1").fill("01")
    expect(el("#idError")).to_contain_text("不能重复")
    el("#id1").fill("100")
    expect(el("#idError")).to_contain_text("0–99")
    expect(el("#all")).to_be_disabled()
    el("#id1").fill("0")
    click('[data-idx="1"][data-move="-1"]')
    expect(el("#id0")).to_have_value("0")
    click('[data-idx="0"][data-move="1"]')
    click('[data-idx="1"][data-move="0"]')
    assert int(value()) == alt
    click("#add")
    el("#id1").fill("25")
    click('[data-tab="0"]')
    click("#all")
    expect(el("#rows tbody tr")).to_have_count(100)
    page.set_viewport_size(dict(width=360, height=780))
    assert el("#modal").evaluate("(e)=>e.scrollWidth<=e.clientWidth")
    for cell in el("#rows tbody tr:first-child td").all()[:2]:
        assert cell.evaluate("(e)=>getComputedStyle(e).whiteSpace==='nowrap'")
    page.set_viewport_size(dict(width=1366, height=900))
    el("#riskOnly").check()
    assert 0 < el("#rows tbody tr").count() < 100
    click("#close")

    k = int(value())
    click("#config")
    preset_name, preset = download(page, "#savePreset")
    assert json.loads(preset) == dict(syncpilot=1, k=k, ids=[1,25])
    click("#close")
    click('[data-mode="manual"]')
    check_conflict_labels(page)
    for x in ("-7", "0", "9800", "50024", "65536"):
        el("#k").fill(x)
        expect(el("#error")).to_be_visible()
    el("#k").fill("8190")
    expect(el("#error")).to_be_hidden()
    el("#id1").fill("50")
    click("#config")
    el("#loadConfig").set_input_files(payload("invalid.json", b'{"syncpilot":1,"k":9800,"ids":[1,1]}'))
    expect(el("#subject")).to_have_text("无法导入")
    click("#close")
    click("#config")
    el("#loadConfig").set_input_files(payload(preset_name, preset))
    expect(el("#modal")).to_be_hidden()
    assert int(value()) == k
    expect(el("#id1")).to_have_value("25")
    assert el('[data-mode="manual"]').get_attribute("aria-pressed") == "true"
    print("PASS local layout, language, search, priority, numeric validation, ID table and presets")

    name = SAMPLES[0]
    original = stock[name]
    bad = bytes([original[0]^1])+original[1:]
    upload(page, {"wrong.bin": bad, name: original, "duplicate.bin": original})
    expect(el(".bad")).to_have_count(2)
    expect(el("#generate")).to_be_disabled()
    click('[data-remove="2"]')
    click('[data-remove="0"]')
    expect(el("#generate")).to_be_enabled()
    single_name, single = export(page)
    assert single_name == name[:-4]+f"_sync{k}.bin"
    assert single != original and len(single) == len(original)
    expect(el("#receipt")).to_contain_text(hashlib.sha256(single).hexdigest())
    assert download(page, "#keep") == (preset_name, preset)
    click("#clear")
    upload(page, {single_name: single})
    expect(el("#generate")).to_be_disabled()
    el("#id1").fill("")
    click('[data-mode="restore"]')
    assert export(page) == (name, original)
    expect(el("#keep")).to_have_count(0)
    print("PASS corrupted and duplicate input rejected, BIN round trip without valid ID input")

    click("#clear")
    click('[data-mode="auto"]')
    el("#id1").fill("25")
    assert int(value()) == k
    upload(page, stock)
    assert int(value()) == k
    expect(el("#files")).to_contain_text("MD5")
    expect(el("#files")).to_contain_text("433 MHz")
    layout(page)
    zipped_name, zipped = export(page)
    assert zipped_name == f"SyncPilot_{k}.zip"
    with ZipFile(io.BytesIO(zipped)) as z:
        assert z.testzip() is None and len(z.namelist()) == len(stock)
        modified = {file:z.read(file) for file in z.namelist()}
        assert modified[single_name] == single
        for n, data in stock.items():
            other = modified[n[:-4]+f"_sync{k}.bin"]
            assert data != other and len(data) == len(other)
    click("#clear")
    upload(page, modified)
    expect(el("#generate")).to_be_disabled()
    click('[data-mode="restore"]')
    _, restored = export(page)
    with ZipFile(io.BytesIO(restored)) as z:
        assert z.testzip() is None and {file:z.read(file) for file in z.namelist()} == stock
    print("PASS three-device ZIP, common K, CRC, exact restoration of all inputs")


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("folder", type=Path)
    folder = ap.parse_args().folder
    sources = {name:(folder/name).read_bytes() for name in SAMPLES}
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        context = browser.new_context(offline=True, accept_downloads=True)
        page = context.new_page()
        page.set_default_timeout(6000)
        errors, requests = [], []
        page.on("pageerror", lambda err: errors.append(str(err)))
        page.on("request", lambda req: requests.append(req.url) if not req.url.startswith(("file:", "blob:")) else None)
        page.goto((ROOT/"SyncPilot.html").as_uri())
        exercise(page, sources)
        context.close()
        browser.close()
        assert not errors and not requests, (errors, requests)
        print("PASS offline browser, no external requests or page errors")


if __name__ == "__main__":
    main()
