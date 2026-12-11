# -*- coding: utf-8 -*-
"""Generates mobile mock screens (390x844) for Nostos Radio as HTML, then renders PNGs with headless Chrome."""
import math
import re
import os
import pathlib
import subprocess

BASE = pathlib.Path(__file__).resolve().parent
HTML_DIR = BASE / "html"
PNG_DIR = BASE / "png"
CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"

ICONS = {
    "play": '<polygon points="7 4 20 12 7 20 7 4" fill="currentColor"/>',
    "pause": '<rect x="6" y="4" width="4" height="16" rx="1" fill="currentColor"/><rect x="14" y="4" width="4" height="16" rx="1" fill="currentColor"/>',
    "chev-down": '<polyline points="6 9 12 15 18 9"/>',
    "chev-left": '<polyline points="15 18 9 12 15 6"/>',
    "chev-right": '<polyline points="9 18 15 12 9 6"/>',
    "heart": '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21.2l7.8-7.8 1-1.1a5.5 5.5 0 0 0 0-7.7z"/>',
    "search": '<circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.6" y2="16.6"/>',
    "radio": '<circle cx="12" cy="12" r="2"/><path d="M16.2 7.8a6 6 0 0 1 0 8.4M7.8 16.2a6 6 0 0 1 0-8.4M19.1 4.9a10 10 0 0 1 0 14.2M4.9 19.1a10 10 0 0 1 0-14.2"/>',
    "calendar": '<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>',
    "bookmark": '<path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/>',
    "user": '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    "bell": '<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/>',
    "chat": '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
    "share": '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.6" y1="13.5" x2="15.4" y2="17.5"/><line x1="15.4" y1="6.5" x2="8.6" y2="10.5"/>',
    "timer": '<circle cx="12" cy="13" r="8"/><polyline points="12 9 12 13 15 15"/><line x1="10" y1="2" x2="14" y2="2"/>',
    "download": '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
    "cast": '<path d="M2 16.1A5 5 0 0 1 5.9 20M2 12.05A9 9 0 0 1 9.95 20M2 8V6a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-6"/><line x1="2" y1="20" x2="2.01" y2="20"/>',
    "volume": '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/>',
    "skip-back": '<polygon points="19 20 9 12 19 4 19 20"/><line x1="5" y1="19" x2="5" y2="5"/>',
    "skip-fwd": '<polygon points="5 4 15 12 5 20 5 4"/><line x1="19" y1="5" x2="19" y2="19"/>',
    "star": '<polygon points="12 2 15.1 8.3 22 9.3 17 14.1 18.2 21 12 17.8 5.8 21 7 14.1 2 9.3 8.9 8.3 12 2"/>',
    "plus": '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
    "more": '<circle cx="5" cy="12" r="1.8" fill="currentColor"/><circle cx="12" cy="12" r="1.8" fill="currentColor"/><circle cx="19" cy="12" r="1.8" fill="currentColor"/>',
    "x": '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
    "check": '<polyline points="20 6 9 17 4 12"/>',
    "trash": '<polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/>',
    "grip": '<circle cx="9" cy="6" r="1.5" fill="currentColor"/><circle cx="15" cy="6" r="1.5" fill="currentColor"/><circle cx="9" cy="12" r="1.5" fill="currentColor"/><circle cx="15" cy="12" r="1.5" fill="currentColor"/><circle cx="9" cy="18" r="1.5" fill="currentColor"/><circle cx="15" cy="18" r="1.5" fill="currentColor"/>',
    "sliders": '<line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/>',
    "pin": '<path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/>',
    "send": '<line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/>',
    "info": '<circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/>',
    "external": '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/>',
    "refresh": '<polyline points="23 4 23 10 17 10"/><path d="M20.5 15a9 9 0 1 1-2.1-9.4L23 10"/>',
    "music": '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
    "users": '<circle cx="9" cy="7" r="4"/><path d="M2 21a7 7 0 0 1 14 0"/><path d="M16 3a4 4 0 0 1 0 8M22 21a7 7 0 0 0-4-6.3"/>',
    "globe": '<circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15 15 0 0 1 0 20 15 15 0 0 1 0-20z"/>',
    "logout": '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>',
    "wifi-off": '<line x1="1" y1="1" x2="23" y2="23"/><path d="M16.7 11.1A10 10 0 0 1 22.6 14M5 12.6a10 10 0 0 1 5.2-2.9M10.7 5.1A16 16 0 0 1 22 9M1.4 9a16 16 0 0 1 4-2.6M8.5 16.4a6 6 0 0 1 4.5-1.9"/><line x1="12" y1="20" x2="12.01" y2="20"/>',
    "list": '<line x1="9" y1="6" x2="21" y2="6"/><line x1="9" y1="12" x2="21" y2="12"/><line x1="9" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/>',
    "mail": '<rect x="2" y="4" width="20" height="16" rx="2"/><polyline points="22 6 12 13 2 6"/>',
    "clock": '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
    "scan": '<path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2"/><line x1="7" y1="12" x2="17" y2="12"/>',
}


def ic(name, size=22):
    return (f'<svg width="{size}" height="{size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" '
            f'stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{ICONS[name]}</svg>')


SB = ('<div class="sb"><span>19:46</span><div class="sbr">'
      '<div class="bars"><i style="height:4px"></i><i style="height:6px"></i><i style="height:9px"></i><i style="height:12px"></i></div>'
      '<div class="batt"><b></b></div></div></div>')

CSS = """
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:390px;height:844px;overflow:hidden;background:#0F0F23}
body{font-family:Poppins,system-ui,sans-serif;color:#F8FAFC;-webkit-font-smoothing:antialiased}
button{font-family:inherit;color:inherit;background:none;border:0}
.screen{position:relative;width:390px;height:844px;display:flex;flex-direction:column;overflow:hidden;background:#0F0F23;padding-top:50px}
.sb{position:absolute;top:0;left:0;right:0;height:50px;display:flex;justify-content:space-between;align-items:center;padding:4px 30px 0 40px;font-size:16px;font-weight:600;z-index:20}
.sbr{display:flex;gap:7px;align-items:center}
.bars{display:flex;gap:2px;align-items:flex-end;height:12px}
.bars i{display:block;width:3px;background:#F8FAFC;border-radius:1px}
.batt{width:24px;height:12px;border:1.5px solid #F8FAFC;border-radius:4px;padding:1.5px;position:relative}
.batt:after{content:"";position:absolute;right:-4px;top:3px;width:2px;height:4px;background:#F8FAFC;border-radius:0 1px 1px 0}
.batt b{display:block;height:100%;width:75%;background:#F8FAFC;border-radius:1px}
.hdr{padding:8px 20px 12px;display:flex;align-items:center;justify-content:space-between;gap:12px}
.topbar{padding:4px 10px;display:flex;align-items:center;justify-content:space-between;height:58px;flex:none}
.topbar .center{text-align:center;display:flex;flex-direction:column;align-items:center}
.h1{font-family:Righteous,Poppins,sans-serif;font-weight:400;font-size:30px;line-height:1.1}
.h2{font-size:19px;font-weight:600;line-height:1.25}
.sub{font-size:13px;color:#94A3B8;line-height:1.4}
.small{font-size:11px;letter-spacing:.6px;text-transform:uppercase}
.scroll{flex:1;overflow:hidden;padding:0 20px;min-height:0}
.sec{display:flex;justify-content:space-between;align-items:center;margin:22px 0 10px}
.sec h3{font-size:17px;font-weight:600}
.sec span{font-size:13px;color:#22C55E;font-weight:500}
.card{background:#1B1B30;border-radius:16px;padding:14px}
.ibtn{width:44px;height:44px;display:flex;align-items:center;justify-content:center;border-radius:50%;position:relative;flex:none;color:#F8FAFC}
.ibtn.round{background:#1B1B30}
.dotb{position:absolute;top:9px;right:10px;width:9px;height:9px;border-radius:50%;background:#EF4444;border:2px solid #0F0F23}
.link{color:#22C55E;font-weight:600;font-size:15px;padding:8px}
.av{width:44px;height:44px;border-radius:50%;background:linear-gradient(135deg,#6366F1,#22C55E);display:flex;align-items:center;justify-content:center;font-weight:700;font-size:15px;color:#0F0F23;flex:none}
.chips{display:flex;gap:8px;flex-wrap:wrap}
.chip{display:inline-flex;align-items:center;gap:6px;height:36px;padding:0 14px;border-radius:999px;background:#1B1B30;border:1px solid #312E81;font-size:14px;white-space:nowrap;flex:none}
.chip.on{background:#22C55E;border-color:#22C55E;color:#0F0F23;font-weight:600}
.hscroll{display:flex;gap:12px;overflow:hidden;margin:0 -20px;padding:0 20px}
.row{display:flex;gap:12px;align-items:center;padding:10px 0;border-bottom:1px solid #1E1E36}
.grow{flex:1;min-width:0}
.t{font-size:15px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.s{font-size:13px;color:#94A3B8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.art{flex:none;display:flex;align-items:flex-end;padding:8px;font-size:10px;font-weight:700;letter-spacing:.6px;text-transform:uppercase;color:rgba(255,255,255,.92);text-shadow:0 1px 4px rgba(0,0,0,.45);overflow:hidden;border-radius:12px}
.a1{background:radial-gradient(circle at 30% 25%,#FBBF24 0,transparent 45%),linear-gradient(135deg,#4338CA,#0F0F23)}
.a2{background:radial-gradient(circle at 75% 25%,#22C55E 0,transparent 45%),linear-gradient(160deg,#312E81,#6366F1 70%,#1E1B4B)}
.a3{background:linear-gradient(200deg,#EC4899,#4338CA 55%,#0F0F23)}
.a4{background:repeating-linear-gradient(45deg,#1B1B30 0 14px,#3730A3 14px 28px)}
.a5{background:radial-gradient(circle at 50% 100%,#22C55E 0,transparent 60%),linear-gradient(180deg,#0F172A,#1E1B4B)}
.a6{background:linear-gradient(135deg,#0EA5E9,#1E3A8A)}
.a7{background:linear-gradient(135deg,#F97316,#7C2D12)}
.a8{background:linear-gradient(135deg,#14B8A6,#064E3B)}
.hero{position:relative;height:216px;border-radius:22px;padding:16px;display:flex;flex-direction:column;justify-content:space-between;overflow:hidden;flex:none}
.hero:after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(15,15,35,0) 30%,rgba(15,15,35,.85))}
.hero > *{position:relative;z-index:1}
.live{display:inline-flex;align-items:center;gap:6px;font-size:11px;font-weight:700;letter-spacing:.8px;background:#EF4444;color:#fff;padding:5px 9px;border-radius:6px;align-self:flex-start}
.dot{width:6px;height:6px;border-radius:50%;background:#fff;display:inline-block}
.pbtn{width:56px;height:56px;border-radius:50%;background:#22C55E;color:#0F0F23;display:flex;align-items:center;justify-content:center;flex:none}
.pbtn.sm{width:40px;height:40px}
.pbig{width:76px;height:76px;border-radius:50%;background:#22C55E;color:#0F0F23;display:flex;align-items:center;justify-content:center;flex:none}
.mini{margin:0 12px 8px;background:#24243D;border-radius:16px;padding:8px;display:flex;align-items:center;gap:10px;flex:none;box-shadow:0 8px 24px rgba(0,0,0,.35)}
.mini .pbtn{width:40px;height:40px}
.tab{height:88px;flex:none;background:#0F0F23;border-top:1px solid #1E1E36;display:flex;justify-content:space-around;padding:10px 6px 0}
.tab div{display:flex;flex-direction:column;align-items:center;gap:4px;font-size:11px;color:#94A3B8;width:64px}
.tab div.on{color:#22C55E;font-weight:600}
.home{position:absolute;bottom:8px;left:50%;margin-left:-67px;width:134px;height:5px;border-radius:3px;background:#F8FAFC;z-index:30}
.dim{position:absolute;top:0;left:0;right:0;bottom:0;background:rgba(5,5,15,.62);z-index:10}
.sheet{position:absolute;left:0;right:0;bottom:0;background:#1B1B30;border-radius:26px 26px 0 0;padding:10px 20px 40px;z-index:11}
.grab{width:40px;height:5px;border-radius:3px;background:#4B5563;margin:0 auto 14px}
.wave{display:flex;align-items:center;justify-content:space-between;height:56px;gap:3px}
.wave i{display:block;width:3px;border-radius:2px;background:#3F3F5C;flex:none}
.wave i.p{background:#22C55E}
.lbar{display:flex;justify-content:space-between;font-size:12px;color:#94A3B8;margin-top:6px}
.prog{height:4px;background:#2E2E48;border-radius:2px;position:relative;overflow:hidden;margin-top:8px}
.prog i{position:absolute;left:0;top:0;bottom:0;background:#22C55E;border-radius:2px}
.seg{display:flex;background:#1B1B30;border-radius:12px;padding:4px;gap:4px}
.seg span{flex:1;text-align:center;font-size:13px;padding:9px 4px;border-radius:9px;color:#94A3B8;white-space:nowrap}
.seg span.on{background:#2E2E4A;color:#F8FAFC;font-weight:600}
.btn{height:52px;border-radius:999px;background:#22C55E;color:#0F0F23;font-weight:600;font-size:16px;display:flex;align-items:center;justify-content:center;gap:8px;width:100%}
.btn.ind{background:#4338CA;color:#F8FAFC}
.btn.ghost{background:transparent;border:1px solid #3B3B66;color:#F8FAFC}
.btn.white{background:#F8FAFC;color:#0F0F23}
.btn.sm{height:40px;font-size:14px;width:auto;padding:0 16px}
.btn.dim2{background:#27273B;color:#64748B}
.tg{width:48px;height:28px;border-radius:14px;background:#3B3B5C;position:relative;flex:none}
.tg i{position:absolute;top:3px;left:3px;width:22px;height:22px;border-radius:50%;background:#F8FAFC}
.tg.on{background:#22C55E}
.tg.on i{left:23px;background:#0F0F23}
.days{display:flex;justify-content:space-between;gap:4px}
.day{flex:1;height:64px;border-radius:14px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;font-size:12px;color:#94A3B8}
.day b{font-size:17px;color:#F8FAFC}
.day.on{background:#22C55E;color:#0F0F23}
.day.on b{color:#0F0F23}
.tl{display:flex;gap:10px;margin-bottom:10px}
.tl .tm{width:44px;font-size:13px;color:#94A3B8;padding-top:14px;flex:none}
.ev{flex:1;background:#1B1B30;border-radius:16px;padding:14px;border-left:3px solid #312E81;min-width:0}
.ev.live{border-left-color:#22C55E;background:#1D2B25}
.ev.past{opacity:.5}
.tag{display:inline-block;font-size:11px;padding:3px 8px;border-radius:6px;background:#27273B;color:#CBD5E1;margin:4px 4px 0 0}
.bubble{max-width:270px;padding:10px 14px;border-radius:18px;font-size:14px;line-height:1.4;background:#1B1B30}
.bubble.me{background:#22C55E;color:#0F0F23;margin-left:auto;border-bottom-right-radius:6px}
.bubble.them{border-bottom-left-radius:6px}
.bname{font-size:12px;color:#94A3B8;margin-bottom:3px}
.splash{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;background:radial-gradient(circle at 50% 35%,#4338CA 0,#1E1B4B 35%,#0F0F23 70%);position:relative}
.logo{width:96px;height:96px;border-radius:28px;background:#22C55E;color:#0F0F23;display:flex;align-items:center;justify-content:center}
.wm{font-family:Righteous,Poppins,sans-serif;font-size:48px;line-height:1}
.wm2{font-size:14px;letter-spacing:8px;color:#22C55E;font-weight:600}
.tagline{color:#CBD5E1;font-size:15px}
.loader{width:120px;height:4px;border-radius:2px;background:#27273B;overflow:hidden;margin-top:24px}
.loader i{display:block;width:45%;height:100%;background:#22C55E}
.opt{height:56px;border-radius:14px;background:#24243D;display:flex;align-items:center;justify-content:center;font-size:15px;font-weight:600}
.opt.on{background:#22C55E;color:#0F0F23}
.grid3{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}
.glass{background:rgba(255,255,255,.14);border:1px solid rgba(255,255,255,.14);border-radius:20px;padding:14px;backdrop-filter:blur(12px)}
.island{position:absolute;top:11px;left:50%;margin-left:-62px;width:124px;height:36px;background:#000;border-radius:20px;z-index:40}
.alert{background:#3A2A08;border:1px solid #92400E;border-radius:16px;padding:14px;display:flex;gap:12px;align-items:flex-start}
.empty{text-align:center;display:flex;flex-direction:column;align-items:center;gap:10px;padding:24px 10px}
.eicon{width:88px;height:88px;border-radius:50%;background:#1B1B30;color:#22C55E;display:flex;align-items:center;justify-content:center}
.sett{display:flex;align-items:center;gap:12px;padding:14px 0;border-bottom:1px solid #1E1E36}
.lbl{font-size:12px;letter-spacing:.8px;text-transform:uppercase;color:#94A3B8;margin:20px 0 4px;font-weight:600}
.pcircle{width:84px;height:84px;border-radius:50%;background:linear-gradient(135deg,#6366F1,#22C55E);display:flex;align-items:center;justify-content:center;font-size:28px;font-weight:700;color:#0F0F23}
.stat{flex:1;text-align:center}
.stat b{font-size:22px;display:block}
.stat span{font-size:12px;color:#94A3B8}
.pv{position:relative}
.tabline{display:flex;gap:22px;border-bottom:1px solid #1E1E36;margin-bottom:6px}
.tabline span{font-size:15px;color:#94A3B8;padding:10px 0}
.tabline span.on{color:#F8FAFC;font-weight:600;border-bottom:2px solid #22C55E}
.search{height:46px;border-radius:999px;background:#1B1B30;display:flex;align-items:center;gap:10px;padding:0 16px;color:#94A3B8;font-size:15px;flex:1}
.search.act{border:1px solid #22C55E;color:#F8FAFC}
.caret{display:inline-block;width:2px;height:18px;background:#22C55E}
.num{width:24px;font-size:15px;color:#94A3B8;text-align:center;flex:none}
.widget{background:#1B1B30;border-radius:22px;padding:12px;display:flex;flex-direction:column;justify-content:space-between}
"""



OVERRIDES = """
body{font-family:Roboto,system-ui,sans-serif;font-weight:400}
.h1{font-family:'Rubik Mono One',Roboto,sans-serif;font-weight:400;font-size:22px;line-height:1.25;text-transform:uppercase;letter-spacing:.2px}
.h2{font-weight:700}
.t{font-weight:500}
.tl .tm,.lbar,.mono{font-family:'Roboto Mono',monospace}
.btn,.pbtn,.pbig,.chip.on,.day.on,.day.on b,.opt.on,.av,.pcircle,.bubble.me{color:#fff}
.btn{font-weight:700}
.btn.white{color:#1F2124}
.chip.on{border-color:#ED2227}
.tg.on i{background:#fff}
.ev.onair{border-left-color:#ED2227;background:#3A1A1C}
.logoimg{display:block;border-radius:50%}
.splash{background:radial-gradient(circle at 50% 40%,rgba(237,34,39,.38) 0,rgba(31,33,36,0) 62%),#1F2124}
.a1{background:radial-gradient(circle at 28% 22%,#FF4247 0,transparent 48%),linear-gradient(135deg,#7A1013,#1F2124)}
.a2{background:radial-gradient(circle at 78% 24%,#FF7A7E 0,transparent 42%),linear-gradient(160deg,#ED2227,#5A0D10 80%)}
.a3{background:linear-gradient(200deg,#ED2227,#2E3233 60%,#1F2124)}
.a4{background:repeating-linear-gradient(45deg,#2E3233 0 14px,#A31519 14px 28px)}
.a5{background:radial-gradient(circle at 50% 100%,#ED2227 0,transparent 62%),linear-gradient(180deg,#000,#2E3233)}
.a6{background:linear-gradient(135deg,#4A4D4E,#1F2124)}
.a7{background:linear-gradient(135deg,#FF4247,#7A1013)}
.a8{background:linear-gradient(135deg,#6B7174,#2E3233)}
"""

PALETTE = {
    "#0F0F23": "#1F2124", "#0A0A18": "#141618", "#1B1B30": "#2E3233", "#1E1B4B": "#2E3233",
    "#27273B": "#2E3233", "#24243D": "#3A3D3F", "#312E81": "#3D4041", "#3B3B66": "#4A4D4E",
    "#3B3B5C": "#4A4D4E", "#2E2E48": "#4A4D4E", "#2E2E4A": "#4A4D4E", "#3F3F5C": "#4A4D4E",
    "#1E1E36": "#343839", "#4338CA": "#ED2227", "#6366F1": "#FF4247", "#3730A3": "#7A1013",
    "#22C55E": "#ED2227", "#EF4444": "#ED2227", "#1D2B25": "#3A1A1C", "#4B5563": "#6B7174",
    "#64748B": "#8A9094", "#94A3B8": "#A8AEB1", "#CBD5E1": "#D5D9DB", "#E2E8F0": "#E8EAEB",
    "#E0E7FF": "#FFFFFF", "#F8FAFC": "#FFFFFF", "#0F172A": "#1F2124",
}


def theme(text):
    """Map the original palette to the Nostos brand palette (red accent on dark charcoal)."""
    text = re.sub(r"color:\s*#22C55E", "color:#FF4247", text, flags=re.I)   # red text on dark needs the lighter red
    text = re.sub(r"color:\s*#EF4444", "color:#FF4247", text, flags=re.I)
    text = re.sub(r"#[0-9A-Fa-f]{6}\b", lambda m: PALETTE.get(m.group(0).upper(), m.group(0)), text)
    return text.replace("15,15,35", "31,33,36").replace("5,5,15", "0,0,0")



def page(title, body):
    return theme('<!doctype html><html><head><meta charset="utf-8">'
            '<meta name="viewport" content="width=390,initial-scale=1">'
            f'<title>{title}</title>'
            '<link href="https://fonts.googleapis.com/css2?family=Roboto:wght@300;400;500;700&family=Roboto+Mono:wght@400;500&family=Rubik+Mono+One&display=block" rel="stylesheet">'
            f'<style>{CSS}{OVERRIDES}</style></head><body><div class="screen">{body}</div></body></html>')


TABS = [("Live", "radio"), ("Schedule", "calendar"), ("Discover", "search"), ("Library", "bookmark"), ("Profile", "user")]


def tabbar(active):
    items = "".join(
        f'<div class="{"on" if i == active else ""}">{ic(icn, 22)}<span>{lab}</span></div>'
        for i, (lab, icn) in enumerate(TABS))
    return f'<nav class="tab">{items}</nav><div class="home"></div>'


def mini(title, sub, kind="a2"):
    return (f'<div class="mini"><div class="art {kind}" style="width:44px;height:44px;border-radius:10px"></div>'
            f'<div class="grow"><div class="t">{title}</div><div class="s">{sub}</div></div>'
            f'<button class="ibtn" style="width:36px;height:36px">{ic("heart", 20)}</button>'
            f'<button class="pbtn">{ic("pause", 18)}</button></div>')


def wave(n=44, progress=0.4):
    bars = []
    for i in range(n):
        v = abs(math.sin(i * 0.71) * 0.6 + math.sin(i * 1.93) * 0.4)
        h = int(10 + v * 46)
        cls = "p" if i / n < progress else ""
        bars.append(f'<i class="{cls}" style="height:{h}px"></i>')
    return f'<div class="wave">{"".join(bars)}</div>'


def srow(kind, size, title, sub, right="", progress=None, radius=12):
    prog = f'<div class="prog"><i style="width:{progress}%"></i></div>' if progress is not None else ""
    return (f'<div class="row"><div class="art {kind}" style="width:{size}px;height:{size}px;border-radius:{radius}px"></div>'
            f'<div class="grow"><div class="t">{title}</div><div class="s">{sub}</div>{prog}</div>{right}</div>')


def toggle(on):
    return f'<span class="tg {"on" if on else ""}"><i></i></span>'


def setting(label, sub="", right=""):
    s = f'<div class="s">{sub}</div>' if sub else ""
    return (f'<div class="sett"><div class="grow"><div class="t" style="font-weight:500">{label}</div>{s}</div>'
            f'{right}</div>')


def topbar(left_icon, title, subtitle="", right_icon="more"):
    left = f'<button class="ibtn">{ic(left_icon, 26)}</button>'
    right = f'<button class="ibtn">{ic(right_icon, 24)}</button>' if right_icon else '<span style="width:44px"></span>'
    sub = f'<span class="sub small">{subtitle}</span>' if subtitle else ""
    return f'<div class="topbar">{left}<div class="center">{sub}<b style="font-size:16px">{title}</b></div>{right}</div>'


def home_body():
    upnext = "".join(
        f'<div style="width:150px;flex:none"><div class="art {k}" style="width:150px;height:150px;border-radius:16px"></div>'
        f'<div class="t" style="margin-top:8px">{t}</div><div class="s">{s}</div></div>'
        for t, s, k in [("Sunset Sessions", "20:00 · House", "a1"), ("Late Night Drift", "22:00 · Electronic", "a3"),
                         ("Night Shift", "00:00 · Experimental", "a4")])
    return SB + f"""
<div class="hdr">
  <div style="display:flex;gap:12px;align-items:center"><img class="logoimg" src="../assets/logo.png" width="44" height="44" alt="Nostos Radio 100.6">
    <div><div class="sub">Good evening</div><div class="h2">Maria</div></div></div>
  <div style="display:flex;gap:2px"><button class="ibtn round">{ic("search", 20)}</button>
    <button class="ibtn round">{ic("bell", 20)}<i class="dotb"></i></button></div>
</div>
<div class="scroll">
  <div class="hero a2">
    <span class="live"><i class="dot"></i>LIVE NOW</span>
    <div><div class="h2" style="font-size:24px">Warm Signal</div>
      <div class="sub" style="color:#E2E8F0">with Mira Osei · 18:00–20:00 · 1.2k listening</div></div>
    <div style="display:flex;justify-content:space-between;align-items:center">
      <span class="sub" style="color:#E2E8F0">Nostos 100.6 · 256 kbps</span><button class="pbtn">{ic("play", 24)}</button></div>
  </div>
  <div class="sec"><h3>Up next</h3><span>See all</span></div>
  <div class="hscroll">{upnext}</div>
  <div class="sec"><h3>Recently played</h3><span>Clear</span></div>
  {srow("a1", 52, "Soft Signals, Ep. 48", "Late Night Drift · 1:37 left", progress=34)}
  {srow("a4", 52, "Morning Tape", "Ambient · Ep. 12 · Finished", right=ic("check", 18))}
  {srow("a6", 52, "Crate Digger", "Soul & Funk · Paused at 22:10", progress=60)}
</div>
{mini("Warm Signal", "Nostos 100.6 · Live", "a2")}
{tabbar(0)}
"""


def live_body():
    return SB + f"""
{topbar("chev-down", "Nostos 100.6", "Playing live", "more")}
<div class="scroll" style="padding-top:4px">
  <div class="art a2" style="width:300px;height:300px;border-radius:24px;margin:0 auto;position:relative">
    <span class="live" style="position:absolute;top:14px;left:14px">LIVE</span>
    <span style="font-size:14px;color:#F8FAFC;letter-spacing:.4px">WARM SIGNAL</span></div>
  <div style="display:flex;justify-content:space-between;align-items:center;margin-top:18px">
    <div class="grow"><div class="h2" style="font-size:22px">Warm Signal</div><div class="sub">with Mira Osei</div></div>
    <button class="ibtn">{ic("heart", 24)}</button>
  </div>
  <div style="display:flex;gap:8px;margin-top:14px">
    <div class="card" style="flex:1;padding:10px"><div class="sub small">Now · 18:00–20:00</div><div class="t">Warm Signal</div></div>
    <div class="card" style="flex:1;padding:10px"><div class="sub small">Next · 20:00</div><div class="t">Sunset Sessions</div></div>
  </div>
  {wave(44, 0.62)}
  <div class="lbar"><span>Timeshift -4:12</span><span class="live" style="padding:3px 7px">LIVE</span></div>
  <div style="display:flex;justify-content:space-between;align-items:center;margin-top:16px">
    <button class="ibtn">{ic("timer", 24)}</button>
    <button class="ibtn">{ic("skip-back", 26)}</button>
    <button class="pbig">{ic("pause", 32)}</button>
    <button class="ibtn">{ic("skip-fwd", 26)}</button>
    <button class="ibtn">{ic("volume", 24)}</button>
  </div>
  <div style="display:flex;justify-content:space-between;align-items:center;margin-top:20px">
    <button class="ibtn">{ic("cast", 22)}</button>
    <span class="chip" style="height:32px;font-size:12px">HQ 256 kbps</span>
    <span class="chip" style="height:32px;font-size:12px">{ic("chat", 14)} Chat 84</span>
    <button class="ibtn">{ic("share", 22)}</button>
  </div>
</div>
"""


def upcoming_rows():
    return ""


def queue_sheet():
    rows = [("Sunset Sessions", "20:00 · 2h", "a1"), ("Late Night Drift", "22:00 · 2h", "a3"),
            ("Night Shift", "00:00 · 3h", "a4")]
    items = "".join(
        f'<div class="row"><button class="ibtn" style="width:24px;color:#64748B">{ic("grip", 20)}</button>'
        f'<div class="art {k}" style="width:46px;height:46px;border-radius:10px"></div>'
        f'<div class="grow"><div class="t">{t}</div><div class="s">{s}</div></div>'
        f'<button class="ibtn" style="width:32px;height:32px">{ic("x", 18)}</button></div>'
        for t, s, k in rows)
    return f"""
<div class="dim"></div>
<div class="sheet" style="height:560px">
  <div class="grab"></div>
  <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
    <div class="h2">Up next <span class="sub">· 3</span></div><span class="link">Clear</span></div>
  <div class="sub" style="margin-bottom:8px">Autoplay after live shows</div>
  {items}
  <div style="display:flex;justify-content:space-between;align-items:center;margin-top:16px;padding:12px 0;border-bottom:1px solid #1E1E36">
    <div class="t" style="font-weight:500">Autoplay recorded shows</div>{toggle(True)}</div>
  <div style="margin-top:18px"><button class="btn ghost">{ic("plus", 18)} Add from library</button></div>
</div>
"""


def queue_screen():
    return home_body().replace(tabbar(0), tabbar(0)) + queue_sheet()


def sleep_screen():
    opts = ["5 min", "15 min", "30 min", "45 min", "60 min", "End of show"]
    grid = "".join(f'<div class="opt {"on" if o == "30 min" else ""}">{o}</div>' for o in opts)
    return live_body() + f"""
<div class="dim"></div>
<div class="sheet" style="height:520px">
  <div class="grab"></div>
  <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px">
    <div class="h2">Sleep timer</div><span class="sub">Stops at 20:16</span></div>
  <div class="grid3">{grid}</div>
  <div style="margin-top:18px;display:flex;justify-content:space-between;align-items:center">
    <div><div class="t" style="font-weight:500">Fade out volume</div><div class="s">Gentle 30-second fade</div></div>{toggle(True)}</div>
  <div style="margin-top:12px;display:flex;justify-content:space-between;align-items:center">
    <div class="t" style="font-weight:500">Pause on Bluetooth disconnect</div>{toggle(False)}</div>
  <div style="margin-top:22px"><button class="btn">Start 30 min timer</button></div>
</div>
"""


SCREENS = []


def screen(slug, title, features):
    def deco(fn):
        SCREENS.append((slug, title, features, fn))
        return fn
    return deco


@screen("01-splash", "Launch / Splash", [
    "Brand logo and tagline", "Loading state while the stream and schedule load", "Version label"])
def s_splash():
    return SB + """
<div class="splash">
  <img class="logoimg" src="../assets/logo.png" width="190" height="190" alt="Nostos Radio 100.6">
  <p class="tagline mono" style="letter-spacing:2px;margin-top:6px">LISTEN LIVE · ON DEMAND</p>
  <div class="loader"><i></i></div>
  <p class="sub" style="position:absolute;bottom:44px">v1.0.0</p>
</div>
"""


@screen("02-onboarding-genres", "Onboarding: genre picker", [
    "Skip option and step indicator", "Multi-select genre chips for personalisation",
    "Preferences can be changed later", "Primary CTA anchored at thumb reach"])
def s_onboarding():
    genres = ["Ambient", "Jazz", "House", "Techno", "Folk", "Hip-hop", "Experimental", "Soul", "Electronic",
              "Spoken word", "World", "Indie", "Disco", "Dub"]
    on = {"Ambient", "Jazz", "Soul"}
    chips = "".join(f'<span class="chip {"on" if g in on else ""}">{g}</span>' for g in genres)
    return SB + f"""
<div class="hdr"><span class="sub">Step 1 of 3</span><button class="link">Skip</button></div>
<div class="scroll" style="padding-top:10px">
  <h1 class="h1" style="font-size:24px">What do you love to hear?</h1>
  <p class="sub" style="margin:10px 0 22px;font-size:15px">Pick a few genres and we'll tune Nostos to your taste.</p>
  <div class="chips">{chips}</div>
  <div style="display:flex;gap:6px;justify-content:center;margin-top:30px">
    <i style="width:22px;height:6px;border-radius:3px;background:#22C55E"></i>
    <i style="width:6px;height:6px;border-radius:3px;background:#3B3B5C"></i>
    <i style="width:6px;height:6px;border-radius:3px;background:#3B3B5C"></i></div>
</div>
<div style="padding:16px 20px 44px"><button class="btn">Continue</button></div>
"""


@screen("03-sign-in", "Sign in / Create account", [
    "Sign in with Apple and Google", "Email option", "Guest mode (listen without account)",
    "Terms and privacy links"])
def s_signin():
    return SB + """
<div class="scroll" style="display:flex;flex-direction:column;justify-content:center;gap:12px">
  <img class="logoimg" style="margin-bottom:10px" src="../assets/logo.png" width="84" height="84" alt="Nostos Radio 100.6">
  <h1 class="h1" style="font-size:24px">Welcome home</h1>
  <p class="sub" style="font-size:15px;margin-bottom:14px">Sign in to follow shows, save tracks and sync across your devices.</p>
  <button class="btn white">Continue with Apple</button>
  <button class="btn ghost">Continue with Google</button>
  <button class="btn ghost">Continue with email</button>
  <div style="display:flex;align-items:center;gap:12px;margin:8px 0"><i style="flex:1;height:1px;background:#27273B"></i><span class="sub">or</span><i style="flex:1;height:1px;background:#27273B"></i></div>
  <div style="text-align:center"><span class="link">Continue as guest</span></div>
  <p class="sub" style="text-align:center;font-size:12px;margin-top:10px">By continuing you agree to our Terms and Privacy Policy.</p>
</div>
<div style="height:44px"></div>
"""


@screen("04-home-live", "Home / Live hub", [
    "Live-now hero with listener count and quick play", "Up-next carousel",
    "Recently played with resume progress", "Quick search and notifications in header",
    "Persistent mini player above tab bar", "Five-tab bottom navigation"])
def s_home():
    return home_body()


@screen("05-live-player", "Live player (full screen)", [
    "Artwork and show info", "Now / next schedule cards", "Live waveform with timeshift (rewind into the live show)",
    "Sleep timer, favourite, cast, quality indicator, chat entry, share"])
def s_live():
    return live_body()


@screen("06-schedule", "Schedule (weekly EPG)", [
    "Day selector with today highlighted", "Timeline with start times", "Live-now state and progress",
    "Reminder bell per upcoming show", "Genre tags", "Past shows dimmed"])
def s_schedule():
    days = ["M", "T", "W", "T", "F", "S", "S"]
    nums = [23, 24, 25, 26, 27, 28, 29]
    dayhtml = "".join(
        f'<div class="day {"on" if n == 27 else ""}"><span>{d}</span><b>{n}</b></div>' for d, n in zip(days, nums))

    def ev(time, title, tags, state="", bell=True):
        b = f'<span class="ibtn" style="width:34px;height:34px">{ic("bell", 18)}</span>' if bell else ""
        live = '<span class="live" style="margin-bottom:6px">LIVE NOW</span>' if state == "live" else ""
        return (f'<div class="tl"><div class="tm">{time}</div><div class="ev {"onair" if state == "live" else state}">{live}'
                f'<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">'
                f'<div class="grow"><div class="t">{title}</div><div class="s" style="margin-top:2px">{tags}</div></div>{b}</div>'
                f'</div></div>')

    items = (ev("12:00", "Morning Tape", "Ambient · 2h", "past", False)
             + ev("14:00", "Crate Digger", "Soul & Funk · 1h", "past", False)
             + ev("18:00", "Warm Signal", "Jazz · with Mira Osei · 2h", "live", False)
             + ev("20:00", "Sunset Sessions", "House · 2h")
             + ev("22:00", "Late Night Drift", "Electronic · 2h")
             + ev("00:00", "Night Shift", "Experimental · 3h"))
    return SB + f"""
<div class="hdr"><div><div class="sub">Friday, 27 November</div><h1 class="h1">Schedule</h1></div>
  <button class="ibtn round">{ic("sliders", 20)}</button></div>
<div style="padding:0 20px 10px"><div class="days">{dayhtml}</div></div>
<div class="scroll" style="padding-top:8px">{items}</div>
{mini("Warm Signal", "Nostos 100.6 · Live", "a2")}
{tabbar(1)}
"""


@screen("07-show-detail", "Show detail", [
    "Cover art, host and genre tags", "Schedule summary", "Follow and remind-me actions",
    "Episode archive with download per episode", "Tabs: Episodes, About, Tracklist"])
def s_show():
    eps = [("Soft Signals, Ep. 48", "Sat 21 Nov · 1h 52m", "a1"), ("Soft Signals, Ep. 47", "Sat 14 Nov · 1h 49m", "a2"),
           ("Soft Signals, Ep. 46", "Sat 7 Nov · 2h 03m", "a3"), ("Soft Signals, Ep. 45", "Sat 31 Oct · 1h 58m", "a4")]
    rows = "".join(srow(k, 56, t, s, f'<button class="ibtn" style="width:36px;height:36px">{ic("download", 18)}</button>'
                        f'<button class="pbtn sm" style="margin-left:4px">{ic("play", 16)}</button>')
                   for t, s, k in eps)
    return SB + f"""
{topbar("chev-left", "", "", "share")}
<div class="scroll" style="padding-top:0">
  <div style="display:flex;justify-content:center"><div class="art a3" style="width:180px;height:180px;border-radius:22px"></div></div>
  <h1 class="h1" style="font-size:20px;text-align:center;margin-top:16px">Late Night Drift</h1>
  <p class="sub" style="text-align:center;margin-top:4px">with DJ Ana Mora · Fridays 22:00–00:00</p>
  <div style="display:flex;justify-content:center;gap:8px;margin-top:10px">
    <span class="tag">Electronic</span><span class="tag">Ambient</span><span class="tag">Weekly</span></div>
  <div style="display:flex;gap:10px;margin-top:16px">
    <button class="btn ind sm" style="flex:1;height:46px">Follow</button>
    <button class="btn ghost sm" style="flex:1;height:46px">{ic("bell", 16)} Remind me</button>
    <button class="ibtn round" style="width:46px;height:46px">{ic("download", 20)}</button></div>
  <div class="tabline" style="margin-top:18px"><span class="on">Episodes</span><span>About</span><span>Tracklist</span></div>
  {rows}
</div>
"""


@screen("08-episode-player", "On-demand episode player", [
    "Progress scrubber with elapsed and remaining time", "Skip back / forward (15s / 30s)",
    "Playback speed control", "Chapters with current chapter highlighted",
    "Download, share, queue and sleep timer"])
def s_episode():
    chapters = [("00:00", "Intro", "done"), ("06:12", "Ambient mix", "now"), ("19:40", "Interview with Lior", ""),
                ("58:05", "Field recording", "")]
    ch = "".join(
        f'<div class="row" style="padding:10px 0"><span class="s mono" style="width:52px;color:#94A3B8">{t}</span>'
        f'<div class="grow"><div class="t" style="{"color:#22C55E" if st == "now" else ""}">{n}</div></div>'
        f'{ic("check", 16) if st == "done" else ""}</div>'
        for t, n, st in chapters)
    return SB + f"""
{topbar("chev-down", "Episode 48", "Late Night Drift", "more")}
<div class="scroll" style="padding-top:4px">
  <div style="display:flex;justify-content:center"><div class="art a4" style="width:250px;height:250px;border-radius:22px"></div></div>
  <div style="margin-top:18px"><div class="h2">Soft Signals, Ep. 48</div><div class="sub">Late Night Drift · DJ Ana Mora</div></div>
  <div class="prog" style="margin-top:16px;height:6px"><i style="width:34%"></i></div>
  <div class="lbar"><span>14:22</span><span>-1:37:48</span></div>
  <div style="display:flex;justify-content:space-between;align-items:center;margin-top:14px">
    <span class="chip" style="height:34px">1.25×</span>
    <button class="ibtn">{ic("skip-back", 26)}</button>
    <button class="pbig">{ic("pause", 32)}</button>
    <button class="ibtn">{ic("skip-fwd", 26)}</button>
    <button class="ibtn">{ic("timer", 22)}</button></div>
  <div class="card" style="margin-top:16px;padding:6px 14px">{ch}</div>
  <div style="display:flex;justify-content:space-around;margin-top:12px">
    <button class="ibtn">{ic("download", 22)}</button><button class="ibtn">{ic("list", 22)}</button>
    <button class="ibtn">{ic("chat", 22)}</button><button class="ibtn">{ic("share", 22)}</button></div>
</div>
"""


@screen("09-discover", "Discover / Browse", [
    "Search entry point", "Mood chips (Focus, Late night, Morning…)", "Editor's picks feature card",
    "Genre tiles grid", "City channels row", "New this week"])
def s_discover():
    moods = ["Focus", "Late night", "Morning", "Sunday slow", "Dancefloor", "Study", "On the road"]
    chips = "".join(f'<span class="chip {"on" if m == "Focus" else ""}">{m}</span>' for m in moods)
    tiles = "".join(
        f'<div class="art {k}" style="width:165px;height:84px;border-radius:14px;font-size:14px;'
        f'text-transform:none;letter-spacing:0;font-weight:600;padding:12px">{n}</div>'
        for n, k in [("Ambient", "a1"), ("Jazz", "a7"), ("House", "a3"), ("Techno", "a6"), ("Folk", "a8"), ("Spoken word", "a4")])
    cities = "".join(
        f'<div style="text-align:center;width:72px;flex:none"><div class="art {k}" style="width:72px;height:72px;'
        f'border-radius:36px"></div><div class="s" style="margin-top:6px;text-align:center">{n}</div></div>'
        for n, k in [("Athens", "a7"), ("Berlin", "a1"), ("Lagos", "a8"), ("Tokyo", "a3"), ("London", "a6")])
    return SB + f"""
<div class="hdr"><h1 class="h1">Discover</h1><button class="ibtn round">{ic("bell", 20)}</button></div>
<div class="scroll">
  <div class="search" style="flex:none">{ic("search", 20)} Shows, hosts, tracks</div>
  <div class="hscroll" style="margin-top:14px;padding-bottom:2px">{chips}</div>
  <div class="sec"><h3>Editor's picks</h3><span>All</span></div>
  <div class="art a5" style="width:100%;height:170px;border-radius:20px;flex-direction:column;align-items:flex-start;justify-content:flex-end;padding:16px">
    <div class="h2" style="font-size:22px">Summer of Dub</div><div class="sub" style="color:#E2E8F0">Curated by the Nostos team · 6 episodes</div></div>
  <div class="sec"><h3>Browse by genre</h3><span>See all</span></div>
  <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">{tiles}</div>
  <div class="sec"><h3>City channels</h3><span>See all</span></div>
  <div class="hscroll" style="gap:14px">{cities}</div>
</div>
{mini("Warm Signal", "Nostos 100.6 · Live", "a2")}
{tabbar(2)}
"""


@screen("10-search", "Search (results)", [
    "Search field with clear and cancel", "Recent and trending searches (empty state)",
    "Filter tabs: All, Shows, Episodes, Tracks, Hosts", "Mixed results by type", "Play and save directly from results"])
def s_search():
    shows = srow("a3", 56, "Ambient Weather", "Thursdays 18:00", f'<button class="ibtn">{ic("plus", 20)}</button>')
    eps = srow("a1", 56, "Field Notes, Ep. 9", "Ambient · 1h 12m", f'<button class="pbtn sm">{ic("play", 16)}</button>')
    tracks = srow("a6", 56, "Ambient Weather Theme", "Kaho Ito · Single", f'<button class="ibtn">{ic("heart", 20)}</button>')
    hosts = ('<div class="row"><div class="av" style="width:56px;height:56px">KI</div>'
             '<div class="grow"><div class="t">Kaho Ito</div><div class="s">Host · 3 shows</div></div>'
             '<span class="chip" style="height:30px;font-size:12px">Follow</span></div>')
    return SB + f"""
<div class="hdr" style="padding-top:4px"><div class="search act">{ic("search", 20)}<span>ambient</span><span class="caret"></span></div>
  <span class="link" style="padding:0">Cancel</span></div>
<div class="scroll">
  <div class="hscroll" style="margin-top:6px"><span class="chip on">All</span><span class="chip">Shows</span><span class="chip">Episodes</span><span class="chip">Tracks</span><span class="chip">Hosts</span></div>
  <div class="sec" style="margin-top:14px"><h3>Shows</h3><span>See all</span></div>{shows}
  <div class="sec"><h3>Episodes</h3><span>See all</span></div>{eps}
  <div class="sec"><h3>Tracks</h3><span>See all</span></div>{tracks}
  <div class="sec"><h3>Hosts</h3><span>See all</span></div>{hosts}
</div>
"""


@screen("11-tracklist", "Show tracklist (what's playing history)", [
    "Live tracklist for each show", "Now-playing highlight", "Like, add to playlist, open in streaming app",
    "Save or share the full tracklist", "Community track identification note"])
def s_tracklist():
    tracks = [("18:12", "Blue Hour Drift", "Kaho Ito"), ("18:19", "Velvet Static", "Osei & Lin"),
              ("18:27", "Harbour Lights", "Mira Osei"), ("18:34", "Slow Tide", "Northbound"),
              ("18:41", "Paper Moon (Dub)", "Hana Sato"), ("18:50", "Glass Corridor", "Ren Akira")]
    rows = "".join(
        f'<div class="row"><span class="s mono" style="width:44px;color:#94A3B8">{t}</span>'
        f'<div class="grow"><div class="t">{n}</div><div class="s">{a}</div></div>'
        f'<button class="ibtn" style="width:34px;height:34px">{ic("heart", 18)}</button>'
        f'<button class="ibtn" style="width:34px;height:34px">{ic("plus", 18)}</button>'
        f'<button class="ibtn" style="width:34px;height:34px">{ic("external", 18)}</button></div>'
        for t, n, a in tracks)
    return SB + f"""
{topbar("chev-left", "Tracklist", "Warm Signal · Fri 18:00", "share")}
<div class="scroll">
  <div style="display:flex;gap:14px;align-items:center">
    <div class="art a2" style="width:72px;height:72px;border-radius:14px"></div>
    <div class="grow"><div class="h2">Warm Signal</div><div class="sub">with Mira Osei · 9 tracks</div></div></div>
  <div style="display:flex;gap:8px;margin-top:14px"><button class="btn ind sm" style="flex:1;height:44px">Save all to library</button>
    <button class="btn ghost sm" style="flex:1;height:44px">{ic("share", 16)} Share</button></div>
  <div class="card" style="margin-top:16px;display:flex;gap:12px;align-items:center">
    <div class="wave" style="height:34px;flex:1">{"".join(f'<i class="{"p" if i < 18 else ""}" style="height:{8+int(abs(math.sin(i*0.9))*24)}px"></i>' for i in range(30))}</div>
    <div><div class="small" style="color:#22C55E">Now playing</div><div class="t" style="font-size:13px">Blue Hour Drift</div></div></div>
  <div style="margin-top:12px">{rows}</div>
  <p class="sub" style="font-size:12px;margin-top:10px">Tracks are identified by metadata and listener submissions.</p>
</div>
"""


@screen("12-library", "Library", [
    "Segmented view: Shows, Liked, Downloads, History", "Continue-listening card with progress",
    "User playlists and create action", "Saved shows grid"])
def s_library():
    shows = "".join(
        f'<div style="flex:1"><div class="art {k}" style="width:100%;height:104px;border-radius:16px"></div>'
        f'<div class="t" style="margin-top:6px;font-size:14px">{n}</div></div>'
        for n, k in [("Late Night Drift", "a3"), ("Morning Tape", "a4"), ("Crate Digger", "a6")])
    return SB + f"""
<div class="hdr"><h1 class="h1">Library</h1><button class="ibtn round">{ic("plus", 20)}</button></div>
<div class="scroll">
  <div class="seg"><span class="on">Shows</span><span>Liked</span><span>Downloads</span><span>History</span></div>
  <div class="sec"><h3>Continue listening</h3></div>
  <div class="card" style="display:flex;gap:12px;align-items:center">
    <div class="art a1" style="width:56px;height:56px;border-radius:12px"></div>
    <div class="grow"><div class="t">Soft Signals, Ep. 48</div><div class="s">1:37 left</div><div class="prog"><i style="width:34%"></i></div></div>
    <button class="pbtn sm">{ic("play", 16)}</button></div>
  <div class="sec"><h3>Playlists</h3><span>See all</span></div>
  <div class="row" style="padding:8px 0"><div class="art a2" style="width:48px;height:48px;border-radius:10px"></div>
    <div class="grow"><div class="t">Night Sessions</div><div class="s">24 tracks · 1h 42m</div></div></div>
  <div class="row" style="padding:8px 0;border-bottom:none"><div style="width:48px;height:48px;border-radius:10px;border:1px dashed #4B5563;display:flex;align-items:center;justify-content:center;color:#94A3B8">{ic("plus", 20)}</div>
    <div class="grow"><div class="t">New playlist</div></div></div>
  <div class="sec"><h3>Saved shows</h3><span>See all</span></div>
  <div style="display:flex;gap:12px">{shows}</div>
</div>
{mini("Warm Signal", "Nostos 100.6 · Live", "a2")}
{tabbar(3)}
"""


@screen("13-downloads", "Downloads / Offline", [
    "Storage used vs. limit", "Download over Wi-Fi only", "Auto-download new episodes",
    "Per-episode states: done, downloading %, queued, paused", "Delete individual downloads"])
def s_downloads():
    rows = (srow("a1", 52, "Soft Signals, Ep. 48", "Done · 412 MB", f'<span style="color:#22C55E">{ic("check", 20)}</span>')
            + srow("a2", 52, "Warm Signal (Fri)", "Downloading 62%", '', progress=62)
            + srow("a4", 52, "Morning Tape, Ep. 12", "Queued · 1h 20m", f'<button class="ibtn">{ic("x", 18)}</button>')
            + srow("a6", 52, "Crate Digger", "Paused · 180 MB", f'<button class="ibtn">{ic("trash", 18)}</button>'))
    return SB + f"""
{topbar("chev-left", "Downloads", "", "more")}
<div class="scroll">
  <div class="card">
    <div style="display:flex;justify-content:space-between"><span class="t">Storage</span><span class="s">2.4 GB of 8 GB</span></div>
    <div class="prog" style="height:8px"><i style="width:30%"></i></div>
    <div class="s" style="margin-top:10px">Nostos keeps downloads offline. Remove any episode anytime.</div>
  </div>
  <div style="margin-top:6px">
    {setting("Download over Wi-Fi only", "Protects your cellular data", toggle(True))}
    {setting("Auto-download new episodes", "Followed shows", toggle(True))}
    {setting("Delete after playing", "Free up space automatically", toggle(False))}
  </div>
  <div class="sec"><h3>Downloaded</h3><span>Edit</span></div>
  {rows}
</div>
"""


@screen("14-queue-sheet", "Queue / Up next (bottom sheet)", [
    "Reorderable queue with drag handles", "Remove from queue", "Clear queue",
    "Autoplay toggle for recorded shows", "Add from library"])
def s_queue():
    return queue_screen()


@screen("15-sleep-timer-sheet", "Sleep timer (bottom sheet)", [
    "Preset durations and 'end of show' option", "Fade-out volume", "Pause on Bluetooth disconnect",
    "Countdown shown on the player"])
def s_sleep():
    return sleep_screen()


@screen("16-live-chat", "Show chat & track requests", [
    "Live community chat per show", "Pinned now-playing strip", "Online listener count",
    "Reactions (likes) on messages", "Request a track", "Report and moderation controls"])
def s_chat():
    return SB + f"""
{topbar("chev-left", "Warm Signal chat", "1.2k online", "more")}
<div style="padding:0 16px 8px">
  <div class="card" style="padding:10px;display:flex;align-items:center;gap:10px">
    <div class="art a2" style="width:40px;height:40px;border-radius:10px"></div>
    <div class="grow"><div class="s" style="color:#22C55E">Now playing</div><div class="t" style="font-size:14px">Blue Hour Drift · Kaho Ito</div></div>
    <button class="pbtn sm">{ic("play", 16)}</button></div>
</div>
<div class="scroll" style="display:flex;flex-direction:column;gap:12px;padding-top:6px">
  <div style="text-align:center"><span class="chip" style="height:28px;font-size:12px;color:#94A3B8">Mira Osei is on air</span></div>
  <div><div class="bname">jules.l</div><div class="bubble them">That bassline is unreal tonight.</div></div>
  <div class="bubble me" style="margin-left:auto">Can we get the tracklist for the last hour?</div>
  <div><div class="bname">sam_rr</div><div class="bubble them">Ambient set next please <span class="s" style="display:inline-flex;align-items:center;gap:4px;color:#22C55E">{ic("heart", 14)} 12</span></div></div>
  <div><div class="bname">ana.k</div><div class="bubble them">Requested "Slow Tide" on the form. Fingers crossed.</div></div>
</div>
<div style="padding:10px 16px 40px;display:flex;flex-direction:column;gap:10px">
  <div style="display:flex;gap:8px"><span class="chip" style="height:30px;font-size:12px">{ic("music", 14)} Request a track</span><span class="chip" style="height:30px;font-size:12px">{ic("heart", 14)} Like</span></div>
  <div style="display:flex;gap:8px;align-items:center">
    <div class="search" style="height:46px;flex:1;font-size:14px">Say something…</div>
    <button class="pbtn sm">{ic("send", 16)}</button></div>
</div>
"""


@screen("17-notifications", "Notifications & reminders", [
    "Live-now alerts for followed shows", "Show reminders", "New episode and download alerts",
    "Schedule-change notices", "Per-type notification settings"])
def s_notifications():
    def n(kind, icn, t, s, time):
        return (f'<div class="row"><div class="av" style="width:44px;height:44px;background:#27273B;color:#22C55E">{ic(icn, 20)}</div>'
                f'<div class="grow"><div class="t" style="white-space:normal">{t}</div><div class="s">{s}</div></div>'
                f'<span class="s">{time}</span></div>')
    return SB + f"""
<div class="hdr"><h1 class="h1">Alerts</h1><span class="link">Mark all read</span></div>
<div class="scroll">
  <div class="seg"><span class="on">All</span><span>Live</span><span>Reminders</span></div>
  <div class="sec" style="margin-top:14px"><h3>Today</h3></div>
  {n("live", "radio", "Warm Signal is live now", "Nostos 100.6 · with Mira Osei", "18:00")}
  {n("rem", "bell", "Late Night Drift starts at 22:00", "Reminder you set", "Now")}
  {n("ep", "download", "New episode: Soft Signals, Ep. 48", "Downloaded for offline listening", "2h")}
  <div class="sec"><h3>Earlier</h3></div>
  {n("chg", "calendar", "Schedule change: Night Shift to 00:30", "Late Night Drift unchanged", "Yesterday")}
  {n("chat", "chat", "Mira replied in chat", "Your request was accepted", "Mon")}
  <div class="card" style="margin-top:14px">
    <div class="t" style="margin-bottom:4px">Notification settings</div>
    {setting("Live alerts", "When followed shows go live", toggle(True))}
    {setting("Show reminders", "Before a show starts", toggle(True))}
    {setting("Weekly digest", "Top shows and new episodes", toggle(False))}
  </div>
</div>
{tabbar(4)}
"""


@screen("18-profile", "Profile & membership", [
    "Avatar, name and membership badge", "Listening stats (hours, follows, downloads)",
    "Competitions and events promo card", "Listening history, devices, help, sign out"])
def s_profile():
    menu = "".join(
        f'<div class="row" style="padding:14px 0"><span style="color:{c}">{ic(i, 20)}</span>'
        f'<div class="grow t" style="font-weight:500;color:{c}">{l}</div>{ic("chev-right", 18) if i != "logout" else ""}</div>'
        for i, l, c in [("clock", "Listening history", "#F8FAFC"), ("cast", "Connected devices", "#F8FAFC"),
                        ("user", "Edit profile", "#F8FAFC"), ("info", "Help & feedback", "#F8FAFC"),
                        ("logout", "Sign out", "#EF4444")])
    return SB + f"""
<div class="hdr"><h1 class="h1">Profile</h1><button class="ibtn round">{ic("sliders", 20)}</button></div>
<div class="scroll">
  <div style="display:flex;gap:16px;align-items:center">
    <div class="pcircle">MR</div>
    <div><div class="h2">Maria Rossi</div><div class="sub">Listener since 2024</div>
      <span class="tag" style="background:#ED2227;color:#fff;margin-top:6px">Member</span></div></div>
  <div class="card" style="margin-top:18px;display:flex">
    <div class="stat"><b>128h</b><span>Listened</span></div>
    <div class="stat"><b>14</b><span>Shows</span></div>
    <div class="stat"><b>9</b><span>Downloads</span></div></div>
  <div class="card" style="margin-top:12px;background:linear-gradient(135deg,#7A1013,#2E3233)">
    <div class="t" style="font-size:16px">Competitions &amp; events</div>
    <div class="s" style="margin:4px 0 12px">Win tickets and join Nostos 100.6 events.</div>
    <button class="btn sm" style="width:100%">View competitions</button></div>
  <div style="margin-top:8px">{menu}</div>
</div>
{tabbar(4)}
"""


@screen("19-settings", "Settings", [
    "Stream quality (Auto / Standard / High)", "Autoplay and crossfade", "Data saver on cellular",
    "Theme (Dark / System / Light)", "Accessibility: reduce motion, transcripts, text size",
    "Car and device integrations (CarPlay, Android Auto, Chromecast)", "App version"])
def s_settings():
    def seg(opts, on):
        return '<div class="seg" style="width:200px">' + "".join(
            f'<span class="{"on" if o == on else ""}">{o}</span>' for o in opts) + "</div>"
    return SB + f"""
{topbar("chev-left", "Settings", "", None)}
<div class="scroll" style="padding-top:0">
  <div class="lbl">Playback</div>
  {setting("Stream quality", "Higher uses more data", seg(["Auto", "Std", "High"], "High"))}
  {setting("Autoplay recorded shows", "", toggle(True))}
  {setting("Crossfade on-demand", "", toggle(False))}
  <div class="lbl">Data</div>
  {setting("Data saver on cellular", "Lower bitrate off Wi-Fi", toggle(True))}
  <div class="lbl">Appearance</div>
  {setting("Theme", "", seg(["Dark", "System", "Light"], "Dark"))}
  {setting("Text size", "Follows system setting", '<span class="s">Default ›</span>')}
  <div class="lbl">Accessibility</div>
  {setting("Reduce motion", "Limits animations and waveforms", toggle(True))}
  {setting("Transcripts for episodes", "", toggle(True))}
  <div class="lbl">Car & devices</div>
  {setting("CarPlay / Android Auto", "Connected", '<span class="s">›</span>')}
  {setting("Chromecast & speakers", "", '<span class="s">›</span>')}
  <p class="sub" style="text-align:center;margin-top:20px;font-size:12px">Nostos Radio 1.0.0 (120)</p>
</div>
"""


@screen("20-lock-screen-widgets", "Lock screen, Live Activity & widgets", [
    "Lock-screen Live Activity with play and skip controls", "Dynamic Island now-playing state",
    "Show reminder notifications on the lock screen", "Small and medium home-screen widgets"])
def s_lock():
    return f"""
<div class="screen" style="padding-top:0;margin-top:-50px;height:894px;background:linear-gradient(180deg,#7A1013 0%,#2A1012 45%,#1F2124 100%)">
  <div class="island"></div>
  <div style="text-align:center;margin-top:70px">
    <div style="font-size:16px;color:#CBD5E1">Friday 27 November</div>
    <div style="font-size:92px;font-weight:300;line-height:1;letter-spacing:-2px">19:46</div></div>
  <div class="glass" style="margin:26px 14px 0;display:flex;gap:12px;align-items:center">
    <img class="logoimg" src="../assets/logo.png" width="52" height="52" alt="Nostos Radio 100.6">
    <div class="grow"><div class="s" style="color:#22C55E;font-weight:600">LIVE · NOSTOS 100.6</div>
      <div class="t">Warm Signal</div><div class="s">Blue Hour Drift · Kaho Ito</div></div>
    <button class="ibtn" style="width:36px">{ic("skip-back", 20)}</button>
    <button class="pbtn sm">{ic("pause", 16)}</button></div>
  <div class="glass" style="margin:10px 14px 0;display:flex;gap:12px;align-items:center;padding:12px">
    <div style="width:36px;height:36px;border-radius:9px;background:#EF4444;display:flex;align-items:center;justify-content:center">{ic("bell", 18)}</div>
    <div class="grow"><div class="t" style="font-size:14px">Late Night Drift starts at 22:00</div><div class="s">Reminder · 2h 14m</div></div></div>
  <div style="margin:26px 14px 0">
    <div class="sub small" style="margin-bottom:8px">Home screen widgets</div>
    <div style="display:flex;gap:12px">
      <div class="widget" style="width:160px;height:160px;background:#1B1B30">
        <img class="logoimg" src="../assets/logo.png" width="56" height="56" alt="Nostos Radio 100.6">
        <div><div class="s" style="color:#22C55E;font-weight:600">LIVE NOW</div><div class="t">Warm Signal</div></div></div>
      <div class="widget" style="flex:1;height:160px;background:#1B1B30">
        <div class="t" style="font-size:14px">Up next</div>
        <div class="s">20:00 · Sunset Sessions</div><div class="s">22:00 · Late Night Drift</div>
        <div class="s">00:00 · Night Shift</div></div></div>
  </div>
</div>
"""


@screen("21-edge-states", "Edge states: offline, empty, error", [
    "Offline banner with downloads still available", "Empty library onboarding with CTA",
    "Stream interruption with auto-reconnect and manual retry", "Friendly, non-blaming copy"])
def s_edge():
    return SB + f"""
<div class="hdr" style="padding-bottom:6px"><h1 class="h1">Library</h1></div>
<div class="scroll">
  <div class="alert">{ic("wifi-off", 22)}
    <div class="grow"><div class="t" style="font-size:14px">You're offline</div>
      <div class="s" style="color:#FDE68A">Downloaded episodes are still available.</div></div>
    <span class="link" style="color:#FBBF24;padding:0">Retry</span></div>
  <div class="empty" style="margin-top:40px">
    <div class="eicon">{ic("bookmark", 40)}</div>
    <div class="h2">Nothing saved yet</div>
    <p class="sub" style="max-width:260px;text-align:center">Follow shows and like tracks to build your library.</p>
    <button class="btn sm" style="margin-top:6px;width:220px">Explore shows</button>
  </div>
</div>
<div class="sheet" style="position:absolute;left:12px;right:12px;bottom:100px;border-radius:18px;padding:14px;background:#2A1B1F;border:1px solid #7F1D1D;z-index:15">
  <div style="display:flex;gap:12px;align-items:center">{ic("info", 22)}
    <div class="grow"><div class="t" style="font-size:14px">Stream interrupted</div><div class="s">Reconnecting in 5s…</div></div>
    <span class="btn sm" style="height:36px;width:auto;padding:0 14px;font-size:13px">Retry now</span></div></div>
{tabbar(3)}
"""


def build():
    HTML_DIR.mkdir(exist_ok=True)
    PNG_DIR.mkdir(exist_ok=True)
    for slug, title, _features, fn in SCREENS:
        (HTML_DIR / f"{slug}.html").write_text(page(title, fn()), encoding="utf-8")


def render(html_path, png_path, w, h, scale):
    cmd = [CHROME, "--headless=new", "--disable-gpu", "--no-sandbox", "--hide-scrollbars",
           f"--window-size={w},{h}", f"--force-device-scale-factor={scale}",
           "--virtual-time-budget=4000", f"--screenshot={png_path}", html_path.as_uri()]
    subprocess.run(cmd, check=True, timeout=180, capture_output=True)


def build_index():
    cells = "".join(
        f'<div class="cell"><div class="frame"><iframe src="html/{slug}.html" scrolling="no"></iframe></div>'
        f'<div class="cap"><b>{i + 1:02d}</b> {title}</div></div>'
        for i, (slug, title, _f, _fn) in enumerate(SCREENS))
    html = f"""<!doctype html><html><head><meta charset="utf-8"><style>
body{{margin:0;padding:24px;background:#141618;color:#FFFFFF;font-family:Roboto,system-ui,sans-serif;width:1400px}}
h1{{font-family:'Rubik Mono One',sans-serif;font-weight:400;font-size:26px;margin:0 0 6px}}
p.intro{{color:#94A3B8;margin:0 0 20px;font-size:14px}}
.grid{{display:grid;grid-template-columns:repeat(7,1fr);gap:18px 14px}}
.cell{{width:186px}}
.frame{{width:186px;height:403px;overflow:hidden;border-radius:18px;border:1px solid #3D4041;background:#1F2124}}
.frame iframe{{width:390px;height:844px;border:0;transform:scale(.4769);transform-origin:0 0;pointer-events:none}}
.cap{{font-size:12px;color:#CBD5E1;margin-top:8px;line-height:1.3}}
.cap b{{color:#FF4247}}
</style></head><body>
<h1>Nostos Radio 100.6 · Mobile mock screens</h1>
<p class="intro">{len(SCREENS)} screens · 390×844 (iPhone 14 class) · dark theme · Rubik Mono One / Roboto / Roboto Mono · brand red #ED2227</p>
<div class="grid">{cells}</div></body></html>"""
    (BASE / "index.html").write_text(html, encoding="utf-8")


if __name__ == "__main__":
    build()
    build_index()
    from concurrent.futures import ThreadPoolExecutor

    def job(slug):
        render(HTML_DIR / f"{slug}.html", PNG_DIR / f"{slug}.png", 390, 844, 2)
        return slug

    with ThreadPoolExecutor(max_workers=4) as pool:
        for done in pool.map(job, [x[0] for x in SCREENS]):
            print("rendered", done)
    render(BASE / "index.html", BASE / "overview.png", 1480, 1600, 1)
    print("overview done")
