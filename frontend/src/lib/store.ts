import { useSyncExternalStore } from 'react';
import type { FamilyWord, Work } from './types';
import { upgradeWork } from './workflow';

/**
 * プロトタイプ用の保存先。このブラウザの IndexedDB だけに置き、外へは送らない。
 * 本番では API（DynamoDB・S3）に置き換える。
 */

interface State {
  loaded: boolean;
  works: Work[];
  words: FamilyWord[];
}

type StoreName = 'works' | 'words';

const DB_NAME = 'kantan-publish-prototype';
let state: State = { loaded: false, works: [], words: [] };
const listeners = new Set<() => void>();
const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(DB_NAME);

function setState(next: Partial<State>): void {
  state = { ...state, ...next };
  listeners.forEach((listener) => listener());
}

const asPromise = <T>(request: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('indexedDB'));
  });

let opening: Promise<IDBDatabase> | null = null;
function open(): Promise<IDBDatabase> {
  opening ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('works', { keyPath: 'id' });
      request.result.createObjectStore('words', { keyPath: 'id' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('indexedDB'));
  });
  return opening;
}

async function write(
  name: StoreName,
  action: (store: IDBObjectStore) => IDBRequest,
): Promise<void> {
  const db = await open();
  const tx = db.transaction(name, 'readwrite');
  const request = action(tx.objectStore(name));
  // すぐに確定させる。待つと、ページを閉じたときに書き込みが取り消される
  tx.commit();
  await asPromise(request);
  // 別のタブ（子ども用と親用など）で開いている画面にも反映する
  channel?.postMessage('changed');
}

export async function loadStore(): Promise<void> {
  const db = await open();
  const tx = db.transaction(['works', 'words']);
  const [works, words] = await Promise.all([
    asPromise(tx.objectStore('works').getAll() as IDBRequest<Work[]>),
    asPromise(tx.objectStore('words').getAll() as IDBRequest<FamilyWord[]>),
  ]);
  // まだ書き込んでいない編集は、読み込んだ内容で上書きしない
  const unsaved = state.works.filter((w) => pending.has(w.id));
  setState({
    loaded: true,
    works: [...works.filter((w) => !pending.has(w.id)).map(upgradeWork), ...unsaved],
    words,
  });
}

let reloading = 0;
channel?.addEventListener('message', () => {
  // 文字を打つたびに届くので、少し待ってまとめて読み直す
  window.clearTimeout(reloading);
  reloading = window.setTimeout(() => void loadStore(), 200);
});

/**
 * 書き込みが終わっていない作品。変わったらすぐ書く。
 * 書き込み中に変わったものは、終わってから最後の状態だけをもう一度書く。
 * 閉じるときにまとめて書く方法は、写真のある作品で間に合わず、変更が消えたので使わない。
 */
const pending = new Map<string, 'writing' | 'changed'>();

function persist(id: string): void {
  const work = findWork(id);
  if (!work) return;
  if (pending.has(id)) {
    pending.set(id, 'changed');
    return;
  }
  pending.set(id, 'writing');
  void write('works', (store) => store.put(work)).finally(() => {
    const changed = pending.get(id) === 'changed';
    pending.delete(id);
    if (changed) persist(id);
  });
}

export function saveWork(work: Work): void {
  setState({ works: [...state.works.filter((w) => w.id !== work.id), work] });
  persist(work.id);
}

export function deleteWork(id: string): Promise<void> {
  pending.delete(id);
  setState({ works: state.works.filter((w) => w.id !== id) });
  return write('works', (store) => store.delete(id));
}

export function saveWord(word: FamilyWord): Promise<void> {
  setState({ words: [...state.words.filter((w) => w.id !== word.id), word] });
  return write('words', (store) => store.put(word));
}

export function deleteWord(id: string): Promise<void> {
  setState({ words: state.words.filter((w) => w.id !== id) });
  return write('words', (store) => store.delete(id));
}

/** 画面の表示を待たずに、今の作品を取り出す */
export const findWork = (id: string): Work | undefined => state.works.find((w) => w.id === id);

const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const useStore = (): State => useSyncExternalStore(subscribe, () => state);

export const useWork = (id: string | undefined): Work | undefined =>
  useStore().works.find((w) => w.id === id);
