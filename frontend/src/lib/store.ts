import { useSyncExternalStore } from 'react';
import type { FamilyWord, Work } from './types';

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
  await asPromise(action(db.transaction(name, 'readwrite').objectStore(name)));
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
    works: [...works.filter((w) => !pending.has(w.id)), ...unsaved],
    words,
  });
}

channel?.addEventListener('message', () => void loadStore());

/** 1 文字ごとに画像まで書き込まないよう、少し待ってまとめて保存する */
const SAVE_DELAY_MS = 400;
const pending = new Map<string, number>();

function flush(id: string): void {
  window.clearTimeout(pending.get(id));
  pending.delete(id);
  const work = findWork(id);
  if (work) void write('works', (store) => store.put(work));
}

window.addEventListener('pagehide', () => [...pending.keys()].forEach(flush));

export function saveWork(work: Work): void {
  setState({ works: [...state.works.filter((w) => w.id !== work.id), work] });
  window.clearTimeout(pending.get(work.id));
  pending.set(
    work.id,
    window.setTimeout(() => flush(work.id), SAVE_DELAY_MS),
  );
}

export function deleteWork(id: string): Promise<void> {
  window.clearTimeout(pending.get(id));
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
