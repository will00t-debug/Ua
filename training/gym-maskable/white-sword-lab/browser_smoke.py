"""Run with Playwright Chromium. Set CHROMIUM_BIN to use a local executable."""
from pathlib import Path
import os
import re
import sys
from playwright.sync_api import sync_playwright, expect


def check(page):
    page.set_default_timeout(90_000)
    errors, remote = [], []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('request', lambda r: remote.append(r.url) if r.url.startswith('http') else None)
    file = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).with_name('white-sword-lab.html')
    page.goto(file.resolve().as_uri(), timeout=120_000)
    el = page.locator
    expect(el('#prompt')).to_have_text('保留起手牌，還是重抽？')
    for width in (320, 360, 390, 600, 900, 930, 1024, 1360, 390):
        page.set_viewport_size(dict(width=width, height=844))
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), width

    el('#review').click()
    el('#pass').click()
    expect(el('#resultTitle')).to_contain_text('我方敗')
    el('#guard').click()
    expect(el('#resultTitle')).to_contain_text('151')
    el('#nextPoint').click()
    el('#guard').click()
    expect(el('#resultTitle')).to_contain_text('我方勝')
    for index, steps in [(1, '253'), (2, '217')]:
        el('#examples button').nth(index).click()
        el('#guard').click()
        expect(el('#resultTitle')).to_contain_text(steps)
    el('#againstV2').click()
    expect(el('#reviewTitle')).to_contain_text('2 張生命')
    for index, (base, win) in enumerate([(175, 192), (201, 213), (245, 260), (205, 215)]):
        el('#examples button').nth(index).click()
        el('#pass').click()
        expect(el('#resultTitle')).to_contain_text(f'我方敗（共 {base} 步）')
        el('#guard').click()
        expect(el('#resultTitle')).to_contain_text(f'我方勝（共 {win} 步）')
        assert el('#replays').evaluate("d => d.scrollWidth <= d.clientWidth")
    el('#mirrors').click()
    expect(el('#examples button')).to_have_count(3)
    el('#replays .close').click()

    el('#hint').click()
    assert el('#moves .suggest').count() >= 1
    el('#hand button').first.click()
    expect(el('#detail')).to_be_visible()
    original = el('#hand').inner_text()
    el('#auto').click()
    expect(el('#hint')).to_be_enabled(timeout=90_000)
    for action in ('#undo', '#same'):
        el(action).click()
        assert el('#hand').inner_text() == original
    el('#guide').click()
    el('#help .wide').click()

    el('#restart').click()
    el('#bot').select_option('official-v2')
    expect(el('#smart')).to_be_disabled()
    el('#first').select_option('0')
    el('#seed').fill('1411000')
    el('#config button[type=submit]').click()
    el('#hint').click()
    expect(el('#pick')).to_contain_text('白劍 v2')
    el('#moves button').first.click()
    expect(el('#hint')).to_be_enabled(timeout=90_000)

    el('#restart').click()
    el('#mode').select_option('watch')
    el('#bot').select_option('continue-2')
    el('#lower').select_option('retrain-1')
    el('#seed').fill('2820013')
    el('#first').select_option('1')
    el('#smart').check()
    el('#smartSeat').select_option('1')
    el('#config button[type=submit]').click()
    el('#auto').click()
    expect(el('#counter')).to_have_text('1 步')
    el('#hint').click()
    advanced = re.compile(r'^(?:[4-9]|[1-9]\d+) 步')
    expect(el('#counter')).to_have_text(advanced, timeout=90_000)
    el('#hint').click()
    el('#review').click()
    el('#examples button').nth(2).click()
    el('#watchCase').click()
    expect(el('#counter')).to_have_text(advanced, timeout=90_000)
    el('#hint').click()
    expect(el('#foot')).to_contain_text('牌序 2820013')
    advance_to_end = """() => {
      const get = id => document.getElementById(id);
      for(let i=0; i<360 && get('turn').textContent!=='對局結束' && get('warning').hidden; i++)
        get('auto').click();
    }"""
    page.evaluate(advance_to_end)
    expect(el('#warning')).to_be_hidden()
    expect(el('#turn')).to_have_text('對局結束')
    expect(el('#counter')).to_have_text('217 步')
    expect(el('#prompt')).to_have_text('上方獲勝')
    el('#auto').click()
    expect(el('#counter')).to_have_text('0 步')
    el('#review').click()
    el('#againstV2').click()
    el('#watchCase').click()
    expect(el('#tip')).to_contain_text('上方為白劍 v2，下方為續訓版＋推演')
    page.evaluate(advance_to_end)
    expect(el('#turn')).to_have_text('對局結束')
    expect(el('#counter')).to_have_text('192 步')
    expect(el('#prompt')).to_have_text('下方獲勝')
    expect(el('#warning')).to_be_hidden()
    assert not errors, errors
    assert not remote, remote
    print("PASS: screen widths, intervention cases, AI hints, v2, undo, replay, offline, rematch")


if __name__ == '__main__':
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(headless=True, executable_path=os.getenv("CHROMIUM_BIN"),
                                             args=['--disable-dev-shm-usage', '--disable-gpu'])
        try:
            check(browser.new_page(viewport=dict(width=1360, height=900)))
        finally:
            browser.close()
