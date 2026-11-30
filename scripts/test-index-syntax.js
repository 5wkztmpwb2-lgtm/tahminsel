"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const html=fs.readFileSync("index.html","utf8");
const scripts=[...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)]
  .map(match=>match[1]).filter(source=>source.trim());
assert.ok(scripts.length>0,"index.html içinde satır içi uygulama betiği bulunmalı.");
for(const source of scripts)new vm.Script(source,{filename:"index.html:inline-script"});
console.log("Tahminsel ana arayüz JavaScript sözdizimi testi başarılı.");
