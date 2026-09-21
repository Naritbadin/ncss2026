# NCSS Campus Workspace B — Prototype only

Milestone 3 source of truth: tokens.css และ components.css; ดู catalog /components. สี danger แยกเป็น #b4233c และคำสั่งหลักคง #3454cf. root production DESIGN.md ยังไม่ถูกแทนที่

## Overview

User explicitly chose B. Approved comp: ../../.impeccable/mocks/ui-overhaul/direction-b.png. Separate mock exploration, not authority over root DESIGN.md or production.

## Colors

Cobalt #3454cf action; #eef1fc canvas; #182238 text; #56627a secondary; white surfaces; #e6edff selection; school orange #b64613; green #087347 recorded and amber #875400 pending, always with text. Real logo retained. No AI slogans or invented capabilities.

## Typography

Reuse locally built Kanit from .next; heading 25–34px, section heading 21px, body 16px, supporting labels 13px; tabular times.

## Layout

Horizontal desktop navigation, compact recording summary, classroom list and selected-room pane. Teacher check-in/homeroom first. Below 900px: bottom navigation and native dialog for selected room. Explicit show-all/filter controls retain access to complete and pending rooms. Demo banner/role selector are evaluation controls, not proposed production chrome.

## Elevation & Depth

Panel shadow: 0 6px 24px rgba(35,54,114,.07); bounded downward action shadow. No glass/gradient/faux physical texture.

## Shapes

16px panels, 12px detail insets, 10px controls. Pill filters and circular status icons.

## Components

Installed Tailwind v4/PostCSS compiles CSS locally, no CDN. Native controls, dialog, labels and live status. Dialog reveal 180ms only without reduced-motion preference.

## Do's and Don'ts

Mock data only, no env/database/auth. Refresh resets state. Representative three-student form is not complete business logic. Report preview does not export. Calendar/work are detail examples. Root product permissions and full business states must be preserved during later integration.
