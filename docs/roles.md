# 🎭 Tài liệu Roles — Ma Sói Online

---

## Phe Sói 🐺

### Werewolf — Ma Sói thường

| | |
|---|---|
| Phe | Sói |
| Phase | Đêm |
| Số lượng | 1–4 (tuỳ số người) |

Mỗi đêm, tất cả Sói thấy nhau và cùng vote để giết 1 người dân. Kết quả theo đa số — nếu hoà thì target là người được vote nhiều nhất (random nếu vẫn hoà).

Sói có kênh chat riêng (`wolf`) hoạt động suốt game, kể cả ban ngày.

Điều kiện thắng: số Sói còn sống ≥ số Dân còn sống.

Socket events:
- Nhận: `wolf_info` — danh sách đồng đội + danh sách target hợp lệ
- Gửi: `wolf_vote { targetId }`
- Nhận: `wolf_vote_resolved` — target cuối cùng sau khi tất cả vote

---

### WolfCurse — Sói Nguyền

| | |
|---|---|
| Phe | Sói |
| Phase | Đêm |
| Số lượng | 0–1 |

Có 1 lần duy nhất trong cả game: chọn 1 người để nguyền. Nếu đêm đó Sói (bao gồm cả Sói Nguyền) vote giết đúng người bị nguyền — người đó không chết mà trở thành Sói Nguyền, gia nhập phe Sói.

Curse chỉ kích hoạt khi:
1. Sói Nguyền đã dùng curse (`wolf_curse`)
2. Sói vote giết đúng target bị nguyền
3. Target không được Guard bảo vệ hoặc Phù thủy cứu

Nếu target được cứu → curse không kích hoạt (target sống, không thành sói).

Socket events:
- Nhận: `curse_turn` — danh sách target hợp lệ (chỉ khi chưa dùng)
- Gửi: `wolf_curse { targetId }`

---

## Phe Dân 🌾

### Seer — Tiên Tri

| | |
|---|---|
| Phe | Dân |
| Phase | Đêm |
| Số lượng | 0–1 |

Mỗi đêm chọn 1 người để soi. Server trả về `isWolf: true/false` — Tiên tri biết người đó có thuộc phe Sói không, nhưng không biết role cụ thể.

Giới hạn: 1 lần mỗi đêm, không soi bản thân.

Socket events:
- Nhận: `seer_turn { targets[] }`
- Gửi: `seer_check { targetId }`
- Nhận: `seer_result { targetName, isWolf }`

---

### Witch — Phù Thủy

| | |
|---|---|
| Phe | Dân |
| Phase | Đêm |
| Số lượng | 0–1 |

Có 2 bình dùng 1 lần trong cả game:
- **Bình cứu**: hủy kill của Sói đêm đó (chỉ cứu được wolf target, không cứu witch poison)
- **Bình độc**: giết 1 người bất kỳ (không bị Guard chặn)

Mỗi đêm chỉ được dùng 1 trong 2 bình (không dùng cả 2 cùng đêm).

Phù thủy biết Sói đang nhắm ai trước khi quyết định.

Socket events:
- Nhận: `witch_turn { wolfTarget, wolfTargetName, hasSavePotion, hasKillPotion, targets[] }`
- Gửi: `witch_action { action: 'save' | 'kill' | 'skip', targetId? }`

---

### Guard — Bảo Vệ (Hiệp Sĩ)

| | |
|---|---|
| Phe | Dân |
| Phase | Đêm |
| Số lượng | 0–1 |

Mỗi đêm chọn 1 người để bảo vệ khỏi Sói. Nếu Sói nhắm đúng người được bảo vệ → kill bị chặn.

Giới hạn:
- Không bảo vệ cùng 1 người 2 đêm liên tiếp
- Có thể tự bảo vệ
- Không chặn được Phù thủy đầu độc

Socket events:
- Nhận: `guard_turn { targets[], lastProtected }`
- Gửi: `guard_protect { targetId }`

---

### Cupid — Thần Tình Yêu

| | |
|---|---|
| Phe | Dân |
| Phase | Đêm 1 (chỉ 1 lần) |
| Số lượng | 0–1 |

Đêm đầu tiên chọn 2 người thành cặp tình nhân. Cả 2 được thông báo riêng về nhau.

Cơ chế tình nhân:
- Nếu 1 người chết → người kia chết theo ngay lập tức
- Nếu 2 người thuộc khác phe (1 Sói + 1 Dân) → họ trở thành phe thứ 3, thắng nếu là 2 người cuối cùng còn sống
- Không thể ghép 2 Sói (bị server chặn)

Socket events:
- Nhận: `cupid_turn { players[] }` (chỉ đêm 1)
- Gửi: `cupid_select { lover1Id, lover2Id }`
- Nhận (lovers): `you_are_lovers { partnerId, partnerName }`

---

### Hunter — Thợ Săn

| | |
|---|---|
| Phe | Dân |
| Phase | Khi chết (trigger) |
| Số lượng | 0–1 |

Không có action ban đêm. Khi chết (dù bị Sói giết ban đêm hay bị treo cổ ban ngày), Hunter được chọn 1 người để kéo chết theo.

Nếu target đã chết trước Hunter → Hunter không kéo được ai.

Socket events:
- Nhận: `hunter_turn { targets[] }` (khi vừa chết)
- Gửi: `hunter_target { targetId }`
- Nhận (all): `hunter_shot { hunterName, targetName, targetRole }`

---

### Villager — Dân Làng

| | |
|---|---|
| Phe | Dân |
| Phase | Ngày |
| Số lượng | 3+ |

Không có skill đặc biệt. Tham gia thảo luận và bỏ phiếu treo cổ ban ngày.

---

### MadScientist — Bác Học Điên

| | |
|---|---|
| Phe | Dân |
| Phase | Đêm |
| Số lượng | 0–1 |

Có 1 lần duy nhất trong cả game: hoán đổi role của 2 người bất kỳ. Việc hoán đổi xảy ra trước khi Sói kill — role mới có hiệu lực ngay trong đêm đó.

Ví dụ: swap Sói và Tiên tri → Sói trở thành Tiên tri, Tiên tri trở thành Sói. Nếu Sói vote kill người vừa thành Sói → kill chính đồng đội.

Socket events:
- Nhận: `mad_scientist_turn { players[] }` (chỉ khi chưa dùng)
- Gửi: `swap_roles { player1Id, player2Id }`

---

### VillageChief — Trưởng Làng

| | |
|---|---|
| Phe | Dân |
| Phase | Ngày |
| Số lượng | 0–1 |

Phiếu vote ban ngày có giá trị gấp đôi (tính là 2 phiếu).

Khi chết (dù bị Sói giết hay bị treo cổ), Trưởng Làng được chọn 1 người còn sống để truyền quyền. Người nhận quyền trở thành Trưởng Làng mới với phiếu đôi.

Socket events:
- Nhận: `chief_must_transfer { alivePlayers[] }` (khi vừa chết)
- Gửi: `chief_transfer { targetId }`
- Nhận (all): `chief_transferred { fromName, toName }`

---

## Phe Thứ 3 🌀

### Angel — Thiên Sứ

| | |
|---|---|
| Phe | Thứ 3 (độc lập) |
| Phase | Passive |
| Số lượng | 0–1 |

Không có skill. Thắng ngay lập tức nếu:
- Bị Sói giết trong đêm 1, hoặc
- Bị treo cổ trong ngày 1

Nếu sống qua ngày 1 → tự động trở thành Dân Làng bình thường, mục tiêu thắng chuyển sang phe Dân.

Angel không được tính vào số Dân khi check win condition của Sói (để tránh Sói thắng sớm vì Angel).

---

### Cặp đôi khác phe (Lovers)

| | |
|---|---|
| Phe | Thứ 3 (khi khác phe) |
| Phase | Passive |

Khi Cupid ghép 1 Sói + 1 Dân thành tình nhân, họ trở thành phe thứ 3. Điều kiện thắng: là 2 người cuối cùng còn sống.

Cặp đôi cùng phe (2 Dân hoặc 2 Sói) vẫn thắng theo phe gốc của mình.

---

## Thứ tự xử lý đêm

Khi đêm kết thúc, server xử lý theo thứ tự:

1. **Mad Scientist swap** — đổi role trước mọi thứ
2. **Wolf attack** — xác định target
3. **Guard shield** — đánh dấu bảo vệ
4. **Witch save** — hủy wolf kill
5. **Wolf Curse** — nếu target bị nguyền và không được cứu → thành sói
6. **Apply wolf kill** — thực sự kill (nếu không bị chặn)
7. **Witch poison** — kill thêm (không bị Guard chặn)
8. **Angel check** — check early win (đêm 1)
9. **Lover chain** — nếu 1 lover chết → người kia chết theo

---

## Conflict resolution

| Tình huống | Kết quả |
|-----------|---------|
| Guard + Witch save cùng target | Target sống, chỉ ghi 1 lần vào `saved` |
| Witch save + Witch poison cùng đêm | Không được — chỉ dùng 1 bình mỗi đêm |
| Witch poison target đã chết (do wolf) | Bỏ qua, không double-kill |
| Curse target được Guard/Witch cứu | Curse không kích hoạt |
| Cả 2 lover chết cùng đêm | Không trigger chain thêm |
| Angel bị Witch poison đêm 1 | Angel vẫn thắng |
| Mad Scientist swap Trưởng Làng | `chiefId` cập nhật ngay |
