import { describe, expect, it } from 'vitest';
import { checkContent } from './privacyCheck';
import { AUTO_LAYOUT, buildSlides, movePhoto, splitSlide } from './slides';
import type { FamilyWord, Work } from './types';
import {
  approvalBlockers,
  approve,
  attachCheck,
  contentOf,
  createWork,
  editWork,
  maskFinding,
  passFinding,
  passedFindings,
  requestApproval,
  returnToChild,
  runCheck,
  unpublish,
  upgradeWork,
  withdrawRequest,
} from './workflow';

const draft = (patch: Partial<Work> = {}): Work => ({
  ...createWork('article'),
  title: 'カブトムシ',
  body: 'よるに よく うごきます。',
  ...patch,
});

const check = (work: Work, words: FamilyWord[] = []): Promise<Work> =>
  attachCheck(work, checkContent(work, words), contentOf(work), words);

const none = { audience: 'family', acceptedFindings: [], confirmedImages: [] } as const;
const approval = (patch: object = {}) => ({
  audience: none.audience,
  acceptedFindings: [] as string[],
  confirmedImages: [] as string[],
  ...patch,
});

describe('公開までの流れ', () => {
  it('つくる → しらべる → おねがい → 承認 で公開される', async () => {
    const requested = await requestApproval(await check(draft()));
    const done = await approve(requested, 'parent', approval(), []);
    expect(done.status).toBe('published');
    expect(done.published?.snapshot.body).toBe('よるに よく うごきます。');
    expect(done.published?.audience).toBe('family');
  });

  it('子どもの権限では、承認も返却も取り下げもできない', async () => {
    const requested = await requestApproval(await check(draft()));
    await expect(approve(requested, 'child', approval(), [])).rejects.toMatchObject({
      code: 'forbidden',
    });
    expect(() => returnToChild(requested, 'child', { stamp: '', text: '' })).toThrow('forbidden');
    const done = await approve(requested, 'parent', approval(), []);
    expect(() => unpublish(done, 'child')).toThrow('forbidden');
  });

  it('お願いした後と公開中は、子どもが中身を変えられない', async () => {
    const requested = await requestApproval(await check(draft()));
    expect(() => editWork(requested, 'child', { body: 'x' })).toThrow('wrong_status');
    const done = await approve(requested, 'parent', approval(), []);
    expect(() => editWork(done, 'child', { body: 'x' })).toThrow('wrong_status');
  });

  it('取り下げると、公開した写しが消える', async () => {
    const done = await approve(
      await requestApproval(await check(draft())),
      'parent',
      approval(),
      [],
    );
    const gone = unpublish(done, 'parent');
    expect(gone.status).toBe('unpublished');
    expect(gone.published).toBeNull();
  });
});

describe('査読を飛ばせない', () => {
  it('調べる前はお願いできない', async () => {
    await expect(requestApproval(draft())).rejects.toMatchObject({ code: 'not_checked' });
  });

  it('中身がなければお願いできない', async () => {
    await expect(requestApproval(draft({ body: ' ' }))).rejects.toMatchObject({ code: 'empty' });
  });

  it('調べた後に変えたら、調べ直しになる', async () => {
    const edited = editWork(await check(draft()), 'child', { body: 'かえた' });
    expect(edited.check).toBeNull();
    expect(edited.status).toBe('draft');
    await expect(requestApproval(edited)).rejects.toMatchObject({ code: 'not_checked' });
  });

  it('editWork を通さずに中身が変わっても、ハッシュの違いで止まる', async () => {
    const checked = await check(draft());
    await expect(requestApproval({ ...checked, body: '090-0000-0000' })).rejects.toMatchObject({
      code: 'changed_after_check',
    });
    const requested = await requestApproval(checked);
    await expect(
      approve({ ...requested, title: 'べつの' }, 'parent', approval(), []),
    ).rejects.toMatchObject({
      code: 'changed_after_check',
    });
  });

  it('調べている間に中身が変わったら、その結果を使わない', async () => {
    const before = draft();
    const after = editWork(before, 'child', { body: '090-0000-0000' });
    await expect(attachCheck(after, [], contentOf(before), [])).rejects.toMatchObject({
      code: 'changed_after_check',
    });
  });
});

describe('指摘が残っていると進めない', () => {
  it('子どもは、直すか「きく」を選ぶまでお願いできない', async () => {
    const checked = await check(draft({ body: '3年2組です' }));
    await expect(requestApproval(checked)).rejects.toMatchObject({ code: 'unresolved_findings' });
    const id = checked.check?.findings[0]?.id ?? '';
    expect((await requestApproval(passFinding(checked, id))).status).toBe('requested');
  });

  it('子どもが「きく」にした指摘は、親が確認するまで承認できない', async () => {
    const checked = await check(draft({ body: '3年2組です' }));
    const id = checked.check?.findings[0]?.id ?? '';
    const requested = await requestApproval(passFinding(checked, id));
    expect(approvalBlockers(requested, approval(), [])).toEqual(['unresolved_findings']);
    expect(
      (await approve(requested, 'parent', approval({ acceptedFindings: [id] }), [])).status,
    ).toBe('published');
  });

  it('画像は 1 枚ずつ確認するまで承認できない', async () => {
    const images = [
      { id: 'a', dataUrl: 'data:,a', pageText: '' },
      { id: 'b', dataUrl: 'data:,b', pageText: '' },
    ];
    const requested = await requestApproval(await check(draft({ images })));
    expect(approvalBlockers(requested, approval({ confirmedImages: ['a'] }), [])).toEqual([
      'unconfirmed_images',
    ]);
    expect(approvalBlockers(requested, approval({ confirmedImages: ['a', 'b'] }), [])).toEqual([]);
  });

  it('登録ワードを含む作品は、親が「問題なし」にしても一般公開できない', async () => {
    const words = [{ id: 'w', label: '名字', value: 'ためし田' }];
    const checked = await check(draft({ body: 'ためし田の いえ' }), words);
    const id = checked.check?.findings[0]?.id ?? '';
    const requested = await requestApproval(passFinding(checked, id));
    const accepted = { acceptedFindings: [id] };
    expect(
      approvalBlockers(requested, approval({ ...accepted, audience: 'public' }), words),
    ).toEqual(['family_word_in_public']);
    expect(approvalBlockers(requested, approval(accepted), words)).toEqual([]);
  });
});

describe('調べ直し', () => {
  it('お願いの後に登録ワードが増えたら、調べ直すまで承認できない', async () => {
    const words = [{ id: 'w', label: '名字', value: 'ためし田' }];
    const requested = await requestApproval(await check(draft({ body: 'ためし田の いえ' })));
    expect(approvalBlockers(requested, approval(), [])).toEqual([]);
    expect(approvalBlockers(requested, approval(), words)).toEqual(['not_checked']);
    await expect(approve(requested, 'parent', approval(), words)).rejects.toMatchObject({
      code: 'not_checked',
    });
    const again = await runCheck(requested, words);
    expect(again.status).toBe('requested');
    expect(approvalBlockers(again, approval(), words)).toEqual(['unresolved_findings']);
  });

  it('「きく」にした指摘は、位置がずれても引き継ぐ。新しい指摘は引き継がない', async () => {
    const first = await runCheck(draft({ body: '090-0000-0000 と 3年2組' }), []);
    const [phone, grade] = first.check?.findings ?? [];
    if (!phone || !grade) throw new Error('指摘がない');
    const passed = passFinding(first, grade.id);
    const edited = editWork(passed, 'child', { body: '（ひみつ） と 3年2組 と taro@example.com' });
    const second = await runCheck(edited, [], passedFindings(passed));
    expect(passedFindings(second).map((f) => f.kind)).toEqual(['class']);
    expect(second.check?.findings.map((f) => f.kind)).toEqual(['class', 'email']);
  });

  it('お願いを取り消すと、査読前に戻る', async () => {
    const requested = await requestApproval(await check(draft()));
    expect(withdrawRequest(requested)).toMatchObject({ status: 'draft', check: null });
    expect(() => withdrawRequest(draft())).toThrow('wrong_status');
  });
});

describe('伏せる', () => {
  it('親が伏せると、お願いされた状態のまま査読前に戻る', async () => {
    const checked = await check(draft({ body: 'でんわは 090-0000-0000 だよ' }));
    const finding = checked.check?.findings[0];
    if (!finding) throw new Error('指摘がない');
    const requested = await requestApproval(passFinding(checked, finding.id));
    const patch = maskFinding(requested, finding, '（ひみつ）');
    const edited = editWork(requested, 'parent', patch ?? {});
    expect(edited.body).toBe('でんわは （ひみつ） だよ');
    expect(edited.status).toBe('requested');
    expect(approvalBlockers(edited, approval(), [])).toEqual(['not_checked']);
  });

  it('スライド内の文字は画像なので置き換えられない', async () => {
    const work = draft({ images: [{ id: 'a', dataUrl: '', pageText: '3年2組' }] });
    const [finding] = checkContent(work);
    if (!finding) throw new Error('指摘がない');
    expect(maskFinding(work, finding, 'x')).toBeNull();
  });
});

describe('スライドの並び', () => {
  const photo = (id: string) => ({ id, dataUrl: `data:${id}`, pageText: '' });
  const pagesOf = (work: Work) =>
    buildSlides(work).flatMap((s) => (s.kind === 'text' ? [[s.text, s.image?.id]] : []));

  it('調べた後に切れ目を変えたら、調べ直しになる', async () => {
    const checked = await check(draft({ body: 'よるに、よく うごきます。' }));
    const slides = splitSlide(checked, 'よるに、'.length);
    expect(editWork(checked, 'child', { slides })).toMatchObject({ status: 'draft', check: null });
    // 画面を通さずに並びだけを差し替えても、お願いできない
    await expect(requestApproval({ ...checked, slides })).rejects.toMatchObject({
      code: 'changed_after_check',
    });
  });

  it('お願いの後に写真の場所が変わっていたら、承認できない', async () => {
    const work = draft({ body: 'いち。\nに。\nさん。', images: [photo('a')] });
    const requested = await requestApproval(await check(work));
    const slides = movePhoto(requested, 'a', 1) ?? AUTO_LAYOUT;
    await expect(
      approve({ ...requested, slides }, 'parent', approval({ confirmedImages: ['a'] }), []),
    ).rejects.toMatchObject({ code: 'changed_after_check' });
    const done = await approve(requested, 'parent', approval({ confirmedImages: ['a'] }), []);
    expect(done.published?.snapshot.slides).toEqual(requested.slides);
  });

  it('言葉を直しても、写真を差し替えても、子どもが決めた並びは残る', () => {
    const body = 'でんわは 090-0000-0000 だよ。\nあかい はな、しろい はな。\nおわり。';
    let work = draft({ body, images: [photo('a')] });
    work = editWork(work, 'child', { slides: splitSlide(work, body.indexOf('しろい')) });
    work = editWork(work, 'child', { slides: movePhoto(work, 'a', 1) ?? AUTO_LAYOUT });
    const before = pagesOf(work);
    expect(before.map(([text]) => text)).toContain('あかい はな、');

    work = editWork(work, 'parent', { body: body.replace('090-0000-0000', '（ひみつ）') });
    work = editWork(work, 'child', { images: [photo('b')] });
    expect(pagesOf(work).slice(1)).toEqual(
      before.slice(1).map(([text, image]) => [text, image && 'b']),
    );
  });

  it('スライドができる前に保存した作品は、調べ直しから始まる', async () => {
    const requested = await requestApproval(await check(draft()));
    const old = { ...requested, slides: undefined } as unknown as Work;
    expect(upgradeWork(old)).toMatchObject({
      status: 'requested',
      check: null,
      slides: AUTO_LAYOUT,
    });
    expect(upgradeWork(requested)).toBe(requested);
  });
});
