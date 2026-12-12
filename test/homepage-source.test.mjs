import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const homepageSource = fs.readFileSync(
    new URL("../src/assets/homepage.html", import.meta.url),
    "utf8"
);

test("homepage editor persists navigation per token path", () => {
    assert.match(
        homepageSource,
        /const HOMEPAGE_STORAGE_PREFIX = 'siteproxy\.homepage\.v1:'/
    );
    assert.match(
        homepageSource,
        /return HOMEPAGE_STORAGE_PREFIX \+ getProxyRoot\(\)/
    );
    assert.match(
        homepageSource,
        /localStorage\.setItem\(homepageStorageKey\(\), JSON\.stringify\(config\)\)/
    );
});

test("homepage editor supports adding, removing and reordering navigation items", () => {
    for (const action of [
        "add-category",
        "category-up",
        "category-down",
        "category-delete",
        "add-site",
        "site-up",
        "site-down",
        "site-delete"
    ]) {
        assert.match(homepageSource, new RegExp(`['"]${action}['"]`));
    }
    assert.match(homepageSource, /function moveEditorItem\(items, index, offset\)/);
});

test("homepage editor validates URLs and renders user content as text", () => {
    assert.match(
        homepageSource,
        /target\.protocol !== 'http:' && target\.protocol !== 'https:'/
    );
    assert.match(homepageSource, /link\.textContent = site\.name/);
    assert.match(homepageSource, /heading\.textContent = category\.name/);
    assert.doesNotMatch(
        homepageSource,
        /homepageCategories\.innerHTML\s*=\s*[\s\S]{0,200}(?:site|category)\./
    );
    assert.doesNotMatch(homepageSource, /还没有分类，请点击“编辑主页”添加。/);
});

test("homepage theme follows browser color preferences", () => {
    assert.match(
        homepageSource,
        /window\.matchMedia\('\(prefers-color-scheme: dark\)'\)/
    );
    assert.match(
        homepageSource,
        /browserDarkMode\.addEventListener\('change', handleBrowserThemeChange\)/
    );
    assert.doesNotMatch(homepageSource, /localStorage\.(?:getItem|setItem)\('theme'/);
    assert.doesNotMatch(homepageSource, /class="theme-toggle"/);
    assert.doesNotMatch(homepageSource, /themeToggle\.addEventListener/);
});
