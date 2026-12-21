# invite-v2 — 레퍼런스 초대장 템플릿 5종 (미리보기용)

잔치모아 무료 모바일 초대장 화면에서 고를 수 있는 **레퍼런스 템플릿 5종**입니다.
기존 3종(에디토리얼·아치 포토북·미니멀 카드)은 `index.html` 안에서 그대로 렌더링되고,
이 5종은 각자 완결된 페이지(`*.html`)를 화면 안 iframe으로 불러와 보여 줍니다.

| 키 | 이름 | 파일 | 대표 인터랙션 |
|---|---|---|---|
| `toourguest` | 투아워게스트 | `toourguest.html` | 에디토리얼 화보 4무드 탭 전환 |
| `salon` | 살롱드레터 | `salon.html` | 오르골 멜로디 BGM 재생/정지 |
| `dibang` | 디방 | `dibang.html` | 민트 리본 봉투 열기/다시 보기 |
| `dienhome` | 디엔네 | `dienhome.html` | 크레용 촛불 톡 → 축복·다시 켜기 (아기 이름 받침에 맞춰 "이를/를") |
| `dani` | 스티커카드 | `dani.html` | 만나요 스티커·하트 붙이기 |

## 데이터가 들어오는 길

1. 앱이 iframe 주소에 `#d=<base64url(JSON)>`로 **글자 데이터만** 실어 보냅니다(이름·날짜·시간·장소·주소·보내는 사람·초대의 글·D-day 기준일).
2. 사진은 용량이 커서 `postMessage`로 따로 넘깁니다(`{type:'janchimoa:v2', photos:[...]}`).
3. `bind.js`가 `[data-bind]`·`[data-html]`·`[data-bind-ph]`·`[data-photo]` 표시를 찾아 값을 채웁니다.
   값이 비어 있으면 해당 줄을 숨기고, 해시·메시지가 아예 없으면 템플릿에 든 **샘플 그대로** 보여 줍니다.
4. 실제 초대장 데이터가 있으면 `[data-sample-only]`(가상 약도·지하철 안내·연락처)는 숨기고
   `[data-real-only]`(네이버 지도·카카오맵 링크)를 보여 줍니다.

## 원본과 다른 점(의도된 수정)

- 가상 계좌(`가상은행 000-0000-0000-00`)와 `tel:010-0000-0000` 연락처는 **지웠습니다**. 남의 초대장에 남의 계좌가 보이면 안 되기 때문입니다.
- 가상 약도(상상역·해운대역 도보 6분)는 실제 장소를 넣었을 때 숨기고 지도 링크로 바꿉니다.
- 푸터의 "INVITATION STUDY 0N / 샘플" 문구는 잔치모아 푸터로 바꿨습니다.
- 참석 여부(RSVP) 폼은 아직 이 기기(localStorage)에만 저장됩니다. 실제 덕담함(Supabase)과 연결하기 전까지는 화면에 그 사실을 적어 둡니다.
- 폰트·사진은 원본의 base64를 `fonts/`·`img/` 파일로 꺼내 중복을 합쳤습니다.

## 다시 만들기

`work/_invite_v2_build/`의 `extract.py` → `build.py` 순서로 원본 HTML에서 다시 생성할 수 있습니다.

## 사진첩(갤러리) — 2026-12-19 추가

- 데이터: 앱 편집기의 사진 목록 `photos` 는 `photos[0]` = 대표 사진, `photos[1..8]` = 사진첩(갤러리) 사진입니다(최대 9장 = 대표 1 + 갤러리 8).
- 각 템플릿 HTML 에 `<section data-v2-gallery hidden>` + `<div data-v2-gallery-list>` 를 두고,
  `bind.js` 가 사진을 채우고 보이기/숨기기를 결정합니다.
  - 갤러리 사진이 있으면 그 사진으로 채웁니다.
  - 공유 링크(shared)인데 사진이 없거나, 대표 사진 1장뿐이면 섹션을 숨깁니다.
  - 미리보기 샘플 상태(공유 링크가 아니고 사진이 없음)에서는 각 템플릿이
    `window.__V2_GALLERY_SLOTS` 로 넘긴 칸 수만큼 **하얀 하트 플레이스홀더 카드**(🤍 + `사진넣기`, 번호 없음)로 채웁니다.
    5종 모두 같은 모습이며 문구는 `window.__V2_GALLERY_CAPTION`(기본 `사진넣기`), 아이콘은 `window.__V2_GALLERY_ICONS`(기본 `['🤍']`)입니다.
  - 플레이스홀더 카드는 버튼이 아니라서 눌러도 라이트박스가 열리지 않습니다(실제 사진만 확대).
- `data-v2-gallery-list` 값은 배치 방식: `wide-grid`(투아워게스트 에디토리얼 그리드) · `slide`(살롱드레터 화보 슬라이드) · `grid`(디방·디엔네·다니 2열).
- 사진을 누르면 `bind.js` 가 넣는 공용 라이트박스(`#v2gLb`, 좌우 이동·스와이프·Esc 닫기)로 크게 봅니다.
- `window.__V2.shared` 로 공유 링크 여부를 넘깁니다(앱 `#d=` 시드의 `shared`).
- 참고: 이 변경은 `README.md` 위쪽 "다시 만들기"(`work/_invite_v2_build/`) 스크립트보다 나중에 HTML 에 직접 반영한 것이라, 원본에서 다시 생성하면 사진첩 삽입분은 사라집니다.

## 구성 박스(켜기/끄기) · 마음 전하실 곳(계좌) — 2026-12-21 추가

- 앱 `invV2Seed()` 가 `sections`(letter·cal·gallery·place·account·wish)와 `accounts`(최대 2개: label·bank·num·holder)를 `#d=` 시드와 `postMessage`로 넘깁니다.
- 각 템플릿에는 섹션마다 `data-v2-sec="…"` 가 붙어 있습니다.
  - `letter` → 초대 인사(intro / invite-text), `cal` → 일시(when), `place` → 장소(where), `wish` → 참석·방명록(rsvp), `account` → 마음 전하실 곳(gift / account)
  - `gallery` → 사진첩(`data-v2-gallery`), `bind.js` 가 사진 유무와 함께 숨김/표시를 결정합니다.
- `sections[key] === false` 인 섹션은 `bind.js` 가 `hidden` 으로 숨깁니다(`[data-v2-sec][hidden]{display:none!important}`).
- `account` 는 기본값 `false` 입니다. 켜져 있고 계좌가 있으면 각 템플릿의 계좌 패널(`data-v2-accounts`)에 계좌 카드와 `계좌번호 복사` 버튼(`[data-copy-acc]`)을 그립니다. 복사하면 `#v2gToast` 로 `계좌번호를 복사했어요` 안내가 뜹니다.
  - 미리보기(비공유)에서 `account` 가 켜져 있지만 계좌가 비어 있으면 템플릿의 안내 문구만 보입니다. 공유 링크(`shared`)에서 계좌가 비어 있으면 계좌 섹션 자체를 숨깁니다.
- 템플릿 파일을 직접 열면(시드·iframe 없음) `bind.js` 가 섹션을 건드리지 않고 기존 샘플 그대로 보여 줍니다.
