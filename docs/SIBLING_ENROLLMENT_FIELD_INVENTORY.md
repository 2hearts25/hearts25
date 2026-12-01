# Sibling enrollment field classification

Reviewed against canonical form 1.3.0-E2 at 331211d before implementation. A is editable carry-forward. B is proposed information that must be reviewed and confirmed for the child. C starts fresh under the current form rules. The table lists stored answers, including hidden and repeated fields. Blank, hidden and unclassified answers are excluded from reuse.

| Section | A | B | C |
| --- | --- | --- | --- |
| Child | c.commLang, c.commLangOther | c.addr, c.city, c.state, c.zip, c.phone (household phone), c.payment (general funding only) | c.first, c.last, c.nick, c.dob, c.start, c.program, c.days, c.from, c.to, c.schedule, c.schoolTransport, c.school, c.grade |
| Parents | For each of p1 and p2, name, home, cell, contactPath, email, workNA, workName, workAddr, workCity, workPhone | For each of p1 and p2, rel, sameAddr, addr, city, state, zip, sameHome. The parent confirms legal authority afresh in the sibling flow, alongside the existing independent signing and accuracy requirements. | p2.has (fresh applicability decision), and for each of p1 and p2, reach (free text may contain child-specific details), share, shareWhat |
| Emergency contacts | — | Each ec row’s name, rel, city, state, phone, other, adult | Each ec row’s canResp and release, which explicitly concern the current child |
| Pickup | — | pu.has and each pu row’s name, rel, phone, subject to fresh confirmation of pickup authorization | pu.idAck, pu.restrict, pu.restrictText and the existing pickup signature acknowledgment |
| Health | — | — | h.provNone, h.provName, h.provAddr, h.provCity, h.provState, h.provPhone, h.allergy, h.allergyTypes, h.allergyDesc, h.allergyAction, h.chronic, h.chronicNeeds, h.chronicDesc, h.procedureDesc, h.devDelay, h.devDesc, h.meds, h.medsDesc, h.medsAtCare, h.diet, h.dietDesc, h.dietModified, h.avoid, h.history, h.other, h.accom, h.services, h.serviceProv, tp.choice, tp.instructions, ins.status, ins.plan, ins.member, ins.group, ins.holder, ins.holderRel, up.insFront, up.insBack |
| Documents | — | — | d.immun, d.conscienceScope, d.conscienceVaccines, d.conscienceText, d.hcp, d.diet, d.med, up.immun, up.physical, up.hcp, up.med, up.diet, up.custody, up.pfcc, up.other, d.separate |
| Family | — | f.immediate, f.household, f.homeLang, f.cultural, f.pets. Review all as potentially different for each child. | f.arrangements (explicitly includes custody), f.changes (may disclose a child-specific custody or safety change), f.prevCare, f.prevCareDesc |
| Development | — | — | pe.traits, pe.traitsOther, pe.more, pe.fearReaction, pe.angerTriggers, pe.fears, pe.comfort, pe.frustration, pe.negBehavior, pe.devInfo, pe.routines, pe.anxious, pe.excited, pe.expect, pe.helpful |
| Daily care | — | — | fe.infant, fe.drinks, fe.amount, fe.fav, fe.dislike, fe.noFeed, fe.seat, sl.bed, sl.wake, sl.nap, sl.trouble, sl.mood, sl.comfort, po.trained, po.method, po.assist, po.signs, po.diaperAck, po.care |
| Emergency transportation | — | — | et.choice, et.denyAction |
| School transportation | — | — | st.school, st.addr, st.teacher, st.room, st.arrive, st.depart, st.days, st.when, st.exit, st.phone, st.parentName, st.parentPhone |
| Media | — | — | m.internal, m.marketing |
| Agreements | — | — | ag.handbook, ag.resCommunity, ag.transIn, ag.transWithin, ag.transOut, ag.staffReviewed, ag.absenceAck, ag.wt |
| Communications | — | — | p1.authTel, p1.authEmail, p1.emergencyOptOut, p2.authTel, p2.authEmail, p2.emergencyOptOut, nl.choice |
| Contract | — | — | pf.auth, pf.copay, pf.copayAmt, pf.dueDay, pf.ack, lp.ack, ag.contractAck |
| Financial | — | — | fin.choice, fin.consent, fin.notice, card holder/name/number/expiry/billing address/city/state/ZIP, availability and card-validation state |
| Signing | — | — | All signature names, relationships, modes, typed attestations, strokes and images, second-signer decision and server timestamps. Every schema acknowledgment starts unchecked (accuracy, esign, emtrans, topical, pickup, school, media, receipts, conscience, pending). |
| Application state | Interface language stays selected as a site preference | — | New UUID, step and conditional state, errors, upload session/file/preview/association state, submission and processing status, PDF/delivery/archive identifiers. Accepted references and names exist only in the current session summary. |

The canonical form has no separate middle-name, legal-authority, mailing-address or safe-sleep acknowledgment field. Existing infant feeding and sleep fields and applicable policy acknowledgments retain their current conditions. Legal authority confirmation in this workflow is an independent UI check and adds no schema field or agreement wording.

Consolidation moved the authority self-attestation from provisional review to the canonical signing acknowledgments. New applications require it and preserve the wording in signed R3 evidence. See the [consolidated release report](CONSOLIDATED_ENROLLMENT_2026-12-01.md).
