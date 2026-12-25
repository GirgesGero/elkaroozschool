import { createClient, type TypedSupabaseClient } from '@/lib/supabase/client';
import {
  normalizeFeedComment,
  normalizeFeedPost,
  type FeedCommentDTO,
  type FeedPostDTO,
  type ToggleReactionResultDTO,
} from '@/contracts/feed.contract';
import type { Profile, ReactionType } from '@/types/database';

export interface FeedSessionPayload {
  authenticated: boolean;
  profile: Profile | null;
  posts: FeedPostDTO[];
}

/**
 * Loads the authenticated user's profile and the latest feed stream in parallel,
 * enriching each post with its comments and caller reaction state.
 */
export async function fetchFeedSessionData(
  client: TypedSupabaseClient = createClient(),
  limit = 25
): Promise<FeedSessionPayload> {
  const {
    data: { session },
  } = await client.auth.getSession();

  if (!session) {
    return { authenticated: false, profile: null, posts: [] };
  }

  const [{ data: userProfile }, { data: postsData }] = await Promise.all([
    client.from('profiles').select('*').eq('id', session.user.id).single(),
    client
      .from('feed_posts')
      .select(
        `
        *,
        author:profiles!feed_posts_author_id_fkey(id, full_name, avatar_url, role_id),
        post_comments(*, author:profiles!post_comments_author_id_fkey(id, full_name, avatar_url))
      `
      )
      .is('deleted_at', null)
      .order('created_at', { ascending: false })
      .limit(limit),
  ]);

  const rawPosts = Array.isArray(postsData) ? postsData : [];
  const postIds = rawPosts.map((p: Record<string, any>) => p.id).filter(Boolean);

  const { data: myReactions } =
    postIds.length > 0
      ? await client
          .from('reactions')
          .select('target_id, reaction_type')
          .eq('target_type', 'POST')
          .eq('user_id', session.user.id)
          .in('target_id', postIds)
      : { data: [] };

  const reactionMap = new Map<string, ReactionType>(
    (myReactions || []).map((r) => [
      r.target_id,
      r.reaction_type as ReactionType,
    ])
  );

  return {
    authenticated: true,
    profile: (userProfile as Profile) ?? null,
    posts: rawPosts.map((p: Record<string, any>) =>
      normalizeFeedPost(p, reactionMap.get(p.id) ?? null)
    ),
  };
}

/**
 * Toggles a post reaction atomically via toggle_post_reaction RPC.
 */
export async function togglePostReaction(
  postId: string,
  reactionType: ReactionType,
  client: TypedSupabaseClient = createClient()
): Promise<ToggleReactionResultDTO> {
  const { data, error } = await client.rpc('toggle_post_reaction', {
    p_post_id: postId,
    p_reaction_type: reactionType,
  });

  const payload = (data && typeof data === 'object' && !Array.isArray(data) ? data : null) as
    | { success?: boolean; message?: string; action?: 'ADDED' | 'REMOVED' | 'UPDATED'; reaction_type?: ReactionType | null }
    | null;

  if (error || payload?.success === false) {
    throw error || new Error(payload?.message || 'Toggle reaction failed');
  }

  return {
    success: true,
    action: payload?.action,
    reaction_type: payload?.reaction_type ?? null,
  };
}

/**
 * Creates a comment on a feed post and returns the normalized DTO with author metadata.
 */
export async function createPostComment(
  postId: string,
  authorId: string,
  commentText: string,
  client: TypedSupabaseClient = createClient()
): Promise<FeedCommentDTO> {
  const trimmed = commentText.trim();
  const { data, error } = await client
    .from('post_comments')
    .insert({
      post_id: postId,
      author_id: authorId,
      content: trimmed,
      comment_text: trimmed,
    })
    .select('*, author:profiles!post_comments_author_id_fkey(id, full_name, avatar_url, role_id)')
    .single();

  if (error || !data) {
    throw error || new Error('Comment creation failed');
  }

  return normalizeFeedComment(data);
}

/**
 * Soft-deletes a feed comment via authoritative soft_delete_comment RPC.
 */
export async function softDeleteComment(
  commentId: string,
  client: TypedSupabaseClient = createClient()
): Promise<void> {
  const { data, error } = await client.rpc('soft_delete_comment', {
    p_comment_id: commentId,
  });

  const payload = (data && typeof data === 'object' && !Array.isArray(data) ? data : null) as
    | { success?: boolean; message?: string }
    | null;

  if (error || payload?.success === false) {
    throw error || new Error(payload?.message || 'Comment soft-delete failed');
  }
}

/**
 * Soft-deletes a feed post via authoritative soft_delete_post RPC.
 */
export async function softDeletePost(
  postId: string,
  client: TypedSupabaseClient = createClient()
): Promise<void> {
  const { data, error } = await client.rpc('soft_delete_post', {
    p_post_id: postId,
  });

  const payload = (data && typeof data === 'object' && !Array.isArray(data) ? data : null) as
    | { success?: boolean; message?: string }
    | null;

  if (error || payload?.success === false) {
    throw error || new Error(payload?.message || 'Post soft-delete failed');
  }
}
