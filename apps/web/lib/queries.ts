import {
  type CreateTreeInput,
  type CreateUserInput,
  GUJARAT_BOUNDS,
  type PlaceResult,
  photonSearchUrl,
  type Reaction,
  type TreePoint,
  toPlaceResults,
} from '@lilotri/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, unwrap } from './api';
import { setToken, useToken } from './session';

const GUJARAT_BBOX = `${GUJARAT_BOUNDS.west},${GUJARAT_BOUNDS.south},${GUJARAT_BOUNDS.east},${GUJARAT_BOUNDS.north}`;

export const qk = {
  trees: ['trees'] as const,
  tree: (id: string) => ['tree', id] as const,
  comments: (id: string) => ['comments', id] as const,
  me: ['me'] as const,
  notifications: ['notifications'] as const,
  stats: ['stats'] as const,
  activity: ['activity'] as const,
  board: (kind: string, city?: string) => ['board', kind, city ?? ''] as const,
};

// ---------- reads ----------
export const useTrees = () =>
  useQuery({
    queryKey: qk.trees,
    queryFn: () => unwrap(api.trees.$get({ query: { bbox: GUJARAT_BBOX } })),
    refetchInterval: 60_000,
  });

export const useTree = (id: string | null) =>
  useQuery({
    queryKey: qk.tree(id ?? ''),
    queryFn: () => unwrap(api.trees[':id'].$get({ param: { id: id! } })),
    enabled: !!id,
  });

export const useComments = (id: string | null) =>
  useQuery({
    queryKey: qk.comments(id ?? ''),
    queryFn: () => unwrap(api.trees[':id'].comments.$get({ param: { id: id! }, query: {} })),
    enabled: !!id,
  });

export function useMe() {
  const token = useToken();
  return useQuery({ queryKey: [...qk.me, token], queryFn: () => unwrap(api.me.$get()), enabled: !!token });
}

export function useNotifications(enabled: boolean) {
  return useQuery({ queryKey: qk.notifications, queryFn: () => unwrap(api.me.notifications.$get()), enabled });
}

export const useStats = () =>
  useQuery({ queryKey: qk.stats, queryFn: () => unwrap(api.stats.$get()), refetchInterval: 30_000 });

// ponytail: polling every 30 s; the Durable Object WebSocket push (plan §3.8) replaces this.
export const useActivity = () =>
  useQuery({ queryKey: qk.activity, queryFn: () => unwrap(api.activity.$get()), refetchInterval: 30_000 });

export const useCityBoard = () =>
  useQuery({ queryKey: qk.board('cities'), queryFn: () => unwrap(api.leaderboard.cities.$get()) });

export const useAreaBoard = (city: string | null) =>
  useQuery({
    queryKey: qk.board('areas', city ?? ''),
    queryFn: () => unwrap(api.leaderboard.areas.$get({ query: { city: city! } })),
    enabled: !!city,
  });

export const useUserBoard = () =>
  useQuery({ queryKey: qk.board('users'), queryFn: () => unwrap(api.leaderboard.users.$get()) });

/** Browser → Photon directly (Photon refuses most Cloudflare Worker traffic); our API only as a fallback. */
export async function searchPlaces(q: string): Promise<PlaceResult[]> {
  const res = await fetch(photonSearchUrl(q), { signal: AbortSignal.timeout(5000) }).catch(() => null);
  if (res?.ok) return toPlaceResults((await res.json()).features, q);
  return unwrap(api.search.$get({ query: { q } }));
}

// ---------- writes ----------
function useRefreshAfterAction() {
  const qc = useQueryClient();
  return () => {
    for (const key of [qk.me, qk.stats, qk.activity, ['board']]) qc.invalidateQueries({ queryKey: key });
  };
}

export const useEmailStart = () =>
  useMutation({ mutationFn: (email: string) => unwrap(api.auth.email.start.$post({ json: { email } })) });

/** Verifies the code; for an existing account this also signs the device in. */
export function useEmailVerify() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { email: string; code: string }) => unwrap(api.auth.email.verify.$post({ json: input })),
    onSuccess: (data) => {
      if (data.status === 'signed_in') {
        setToken(data.token);
        qc.invalidateQueries();
      }
    },
  });
}

export function useJoin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateUserInput) => unwrap(api.users.$post({ json: input })),
    onSuccess: (data) => {
      setToken(data.token);
      qc.invalidateQueries({ queryKey: qk.me });
    },
  });
}

export function useLogout() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => unwrap(api.me.logout.$post()),
    // Sign out locally even if the server call fails: the device must not stay signed in.
    onSettled: () => {
      setToken(null);
      qc.invalidateQueries();
    },
  });
}

export function useUpdateMe() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { username?: string; avatar?: CreateUserInput['avatar'] }) =>
      unwrap(api.me.$patch({ json: input })),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.me }),
  });
}

export function usePlant() {
  const qc = useQueryClient();
  const refresh = useRefreshAfterAction();
  return useMutation({
    mutationFn: (input: CreateTreeInput) => unwrap(api.trees.$post({ json: input })),
    onSuccess: (data) => {
      qc.setQueryData<TreePoint[]>(qk.trees, (old) => (old ? [...old, data.tree] : [data.tree]));
      refresh();
    },
  });
}

export function useWater(treeId: string) {
  const qc = useQueryClient();
  const refresh = useRefreshAfterAction();
  return useMutation({
    mutationFn: () => unwrap(api.trees[':id'].water.$post({ param: { id: treeId } })),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.tree(treeId) });
      qc.invalidateQueries({ queryKey: qk.trees });
      refresh();
    },
  });
}

export function useComment(treeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (json: { body: string; parentId?: string }) =>
      unwrap(api.trees[':id'].comments.$post({ param: { id: treeId }, json })),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.comments(treeId) });
      qc.invalidateQueries({ queryKey: qk.activity });
    },
  });
}

/** Edit, delete and react: each refreshes the tree's comments. */
export function useCommentActions(treeId: string) {
  const qc = useQueryClient();
  const onSuccess = () => qc.invalidateQueries({ queryKey: qk.comments(treeId) });
  return {
    edit: useMutation({
      mutationFn: ({ id, body }: { id: string; body: string }) =>
        unwrap(api.comments[':id'].$patch({ param: { id }, json: { body } })),
      onSuccess,
    }),
    remove: useMutation({
      mutationFn: (id: string) => unwrap(api.comments[':id'].$delete({ param: { id } })),
      onSuccess,
    }),
    react: useMutation({
      mutationFn: ({ id, emoji }: { id: string; emoji: Reaction }) =>
        unwrap(api.comments[':id'].reaction.$post({ param: { id }, json: { emoji } })),
      onSuccess,
    }),
  };
}

export function useReport(treeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (commentId: string) => unwrap(api.comments[':id'].report.$post({ param: { id: commentId } })),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.comments(treeId) }),
  });
}

export function useMarkRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => unwrap(api.me.notifications.read.$post()),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.me }),
  });
}
