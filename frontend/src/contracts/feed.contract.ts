import type { ReactionType } from '@/types/database';

export interface FeedAuthorDTO {
  id: string;
  full_name: string;
  avatar_url: string | null;
  role_id?: string;
}

export interface FeedCommentDTO {
  id: string;
  post_id: string;
  author_id: string;
  content: string;
  comment_text: string;
  created_at: string;
  deleted_at?: string | null;
  author?: FeedAuthorDTO;
}

export interface FeedPostDTO {
  id: string;
  author_id: string;
  content: string;
  content_text?: string;
  group_id: number | null;
  created_at: string;
  images: string[];
  reactions_count: number;
  user_reaction: ReactionType | null;
  author?: {
    id: string;
    full_name: string;
    avatar_url: string | null;
    role_id: string;
  };
  reactions?: Array<{ user_id: string; type?: string; reaction_type?: string }>;
  comments: FeedCommentDTO[];
  post_comments: FeedCommentDTO[];
}

export interface ReactionSummaryDTO {
  likes: number;
  loves: number;
  prays: number;
  userReaction: ReactionType | null;
}

export interface ToggleReactionResultDTO {
  success: boolean;
  action?: string;
  reaction_type?: ReactionType | null;
}

/**
 * Normalizes a raw comment row from post_comments into a strict FeedCommentDTO.
 */
export function normalizeFeedComment(raw: Record<string, any>): FeedCommentDTO {
  const text = String(raw.content || raw.comment_text || '');
  return {
    id: String(raw.id),
    post_id: String(raw.post_id ?? ''),
    author_id: String(raw.author_id ?? ''),
    content: text,
    comment_text: String(raw.comment_text || text),
    created_at: String(raw.created_at ?? ''),
    deleted_at: raw.deleted_at ?? null,
    author: raw.author
      ? {
          id: String(raw.author.id ?? raw.author_id ?? ''),
          full_name: String(raw.author.full_name ?? ''),
          avatar_url: raw.author.avatar_url ?? null,
          role_id: raw.author.role_id,
        }
      : undefined,
  };
}

/**
 * Parses polymorphic image metadata from DB rows into clean URL arrays.
 */
export function parsePostImages(rawImages: unknown): string[] {
  if (Array.isArray(rawImages)) {
    return rawImages.filter((item): item is string => typeof item === 'string' && item.length > 0);
  }
  if (typeof rawImages === 'string' && rawImages.trim().length > 0) {
    try {
      const parsed = JSON.parse(rawImages);
      return Array.isArray(parsed)
        ? parsed.filter((item): item is string => typeof item === 'string' && item.length > 0)
        : [rawImages];
    } catch {
      return [rawImages];
    }
  }
  return [];
}

/**
 * Normalizes a feed post row from Supabase into a UI-ready FeedPostDTO.
 */
export function normalizeFeedPost(
  raw: Record<string, any>,
  myReaction: ReactionType | null = null
): FeedPostDTO {
  const rawComments = Array.isArray(raw.comments)
    ? raw.comments
    : Array.isArray(raw.post_comments)
    ? raw.post_comments
    : [];

  const activeComments = rawComments
    .filter((c: Record<string, any>) => !c?.deleted_at)
    .map((c: Record<string, any>) => normalizeFeedComment(c));

  const content = String(raw.content || raw.content_text || '');

  return {
    id: String(raw.id),
    author_id: String(raw.author_id ?? ''),
    content,
    content_text: typeof raw.content_text === 'string' ? raw.content_text : content,
    group_id: typeof raw.group_id === 'number' ? raw.group_id : null,
    created_at: String(raw.created_at ?? ''),
    images: parsePostImages(raw.images ?? raw.images_metadata),
    reactions_count: typeof raw.reactions_count === 'number' ? Math.max(0, raw.reactions_count) : 0,
    user_reaction: (raw.user_reaction ?? myReaction) || null,
    author: raw.author
      ? {
          id: String(raw.author.id ?? raw.author_id ?? ''),
          full_name: String(raw.author.full_name ?? ''),
          avatar_url: raw.author.avatar_url ?? null,
          role_id: String(raw.author.role_id ?? 'trainee'),
        }
      : undefined,
    reactions: Array.isArray(raw.reactions) ? raw.reactions : undefined,
    comments: activeComments,
    post_comments: activeComments,
  };
}

/**
 * Derives per-reaction counters and the caller's active reaction without double counting.
 */
export function computeInitialReactions(
  post: {
    reactions?: Array<{ user_id: string; type?: string; reaction_type?: string }>;
    reactions_count?: number;
    user_reaction?: ReactionType | null;
  },
  currentUserId?: string
): ReactionSummaryDTO {
  if (Array.isArray(post.reactions)) {
    const getType = (r: { reaction_type?: string; type?: string }) => r?.reaction_type || r?.type;
    const found = post.reactions.find((r) => (r as { user_id?: string }).user_id === currentUserId);
    return {
      likes: post.reactions.filter((r) => getType(r) === 'LIKE').length,
      loves: post.reactions.filter((r) => getType(r) === 'LOVE').length,
      prays: post.reactions.filter((r) => getType(r) === 'PRAY').length,
      userReaction: (found ? getType(found) : null) as ReactionType | null,
    };
  }

  const total = typeof post.reactions_count === 'number' ? Math.max(0, post.reactions_count) : 0;
  const userRx = post.user_reaction ?? null;

  if (total === 0) {
    return { likes: 0, loves: 0, prays: 0, userReaction: userRx };
  }
  if (userRx === 'LIKE') {
    return { likes: 1, loves: Math.max(0, total - 1), prays: 0, userReaction: userRx };
  }
  if (userRx === 'PRAY') {
    return { likes: 0, loves: Math.max(0, total - 1), prays: 1, userReaction: userRx };
  }
  return { likes: 0, loves: total, prays: 0, userReaction: userRx };
}
