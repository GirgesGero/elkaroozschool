'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import MediaCollage from './MediaCollage';
import { DeepLinkService, ShareService } from '@/lib/mobile';
import {
  Heart,
  ThumbsUp,
  MessageCircle,
  Share2,
  MoreHorizontal,
  Trash2,
  Send,
  Sparkles,
  CheckCircle2,
} from 'lucide-react';
import type { ReactionType, Profile } from '@/types/database';
import Avatar from '../components/Avatar';

export interface PostWithAuthor {
  id: string;
  author_id: string;
  content: string;
  group_id: number | null;
  created_at: string;
  images?: string[] | null;
  reactions_count?: number;
  user_reaction?: ReactionType | null;
  author?: {
    id: string;
    full_name: string;
    avatar_url: string | null;
    role_id: string;
  };
  reactions?: Array<{ user_id: string; type?: string; reaction_type?: string }>;
  comments?: any[];
  post_comments?: any[];
}

function buildInitialReactions(post: PostWithAuthor, currentUserId?: string) {
  if (Array.isArray(post.reactions)) {
    const getType = (r: any) => r?.reaction_type || r?.type;
    const found = post.reactions.find((r: any) => r.user_id === currentUserId);
    return {
      likes: post.reactions.filter((r: any) => getType(r) === 'LIKE').length,
      loves: post.reactions.filter((r: any) => getType(r) === 'LOVE').length,
      prays: post.reactions.filter((r: any) => getType(r) === 'PRAY').length,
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

interface FeedPostCardProps {
  post: PostWithAuthor;
  currentUser: Profile | null;
  onOpenProfile: (id: string, role: string) => void;
  onPostDeleted?: (postId: string) => void;
}

export default function FeedPostCard({
  post,
  currentUser,
  onOpenProfile,
  onPostDeleted,
}: FeedPostCardProps) {
  const [reactions, setReactions] = useState<{
    likes: number;
    loves: number;
    prays: number;
    userReaction: ReactionType | null;
  }>(() => buildInitialReactions(post, currentUser?.id));

  const [showComments, setShowComments] = useState(false);
  const [comments, setComments] = useState<any[]>(post.comments || post.post_comments || []);
  const [commentText, setCommentText] = useState('');
  const [isSubmittingComment, setIsSubmittingComment] = useState(false);
  const [deletingCommentId, setDeletingCommentId] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [confirmDeleteStep, setConfirmDeleteStep] = useState(false);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);

  useEffect(() => {
    setReactions(buildInitialReactions(post, currentUser?.id));
    setComments(post.comments || post.post_comments || []);
  }, [post, currentUser?.id]);

  const canDelete =
    currentUser?.role_id === 'admin' ||
    currentUser?.id === post.author_id;

  const handleToggleReaction = async (type: ReactionType) => {
    if (!currentUser) return;
    const supabase = createClient();
    const prevSnapshot = { ...reactions };
    const currentType = reactions.userReaction;

    if (currentType === type) {
      setReactions((prev) => ({
        ...prev,
        [type === 'LIKE' ? 'likes' : type === 'LOVE' ? 'loves' : 'prays']:
          Math.max(0, prev[type === 'LIKE' ? 'likes' : type === 'LOVE' ? 'loves' : 'prays'] - 1),
        userReaction: null,
      }));
    } else {
      setReactions((prev) => {
        const next = { ...prev };
        if (currentType) {
          const key = currentType === 'LIKE' ? 'likes' : currentType === 'LOVE' ? 'loves' : 'prays';
          next[key] = Math.max(0, next[key] - 1);
        }
        const newKey = type === 'LIKE' ? 'likes' : type === 'LOVE' ? 'loves' : 'prays';
        next[newKey] = next[newKey] + 1;
        next.userReaction = type;
        return next;
      });
    }

    const { data, error } = await supabase.rpc('toggle_post_reaction', {
      p_post_id: post.id,
      p_reaction_type: type,
    });
    if (error || data?.success === false) {
      console.error('Toggle reaction error:', error || data);
      setReactions(prevSnapshot);
      setShareFeedback('تعذّر تحديث التفاعل، حاول مرة أخرى.');
      setTimeout(() => setShareFeedback(null), 4000);
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim() || !currentUser || isSubmittingComment) return;

    setIsSubmittingComment(true);
    const supabase = createClient();

    try {
      const trimmed = commentText.trim();
      const { data, error } = await supabase
        .from('post_comments')
        .insert({
          post_id: post.id,
          author_id: currentUser.id,
          content: trimmed,
          comment_text: trimmed,
        })
        .select('*, author:profiles!post_comments_author_id_fkey(id, full_name, avatar_url, role_id)')
        .single();

      if (error || !data) {
        setShareFeedback('تعذّر إرسال التعليق، تحقق من الصلاحيات وحاول مرة أخرى.');
        setTimeout(() => setShareFeedback(null), 4000);
        return;
      }

      setComments((prev) => [...prev, { ...data, content: data.content || data.comment_text || trimmed }]);
      setCommentText('');
    } catch (err) {
      console.error('Comment error:', err);
      setShareFeedback('تعذّر إرسال التعليق، حاول مرة أخرى.');
      setTimeout(() => setShareFeedback(null), 4000);
    } finally {
      setIsSubmittingComment(false);
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    if (!currentUser || deletingCommentId) return;
    setDeletingCommentId(commentId);
    const supabase = createClient();
    try {
      const { data, error } = await supabase.rpc('soft_delete_comment', {
        p_comment_id: commentId,
      });
      if (error || data?.success === false) {
        setShareFeedback('تعذّر حذف التعليق، تحقق من الصلاحيات وحاول مرة أخرى.');
        setTimeout(() => setShareFeedback(null), 4000);
        return;
      }
      setComments((prev) => prev.filter((c) => c.id !== commentId));
    } catch (err) {
      console.error('Delete comment error:', err);
      setShareFeedback('تعذّر حذف التعليق، حاول مرة أخرى.');
      setTimeout(() => setShareFeedback(null), 4000);
    } finally {
      setDeletingCommentId(null);
    }
  };

  const handleDeletePost = async () => {
    if (!confirmDeleteStep) {
      setConfirmDeleteStep(true);
      return;
    }
    setIsDeleting(true);
    const supabase = createClient();
    try {
      const { data, error } = await supabase.rpc('soft_delete_post', {
        p_post_id: post.id,
      });
      if (error || data?.success === false) {
        throw error || new Error(data?.message || 'Delete failed');
      }
      if (onPostDeleted) onPostDeleted(post.id);
    } catch (err) {
      console.error('Delete error:', err);
      setShareFeedback('تعذّر حذف المنشور، تحقق من الصلاحيات وحاول مرة أخرى.');
      setTimeout(() => setShareFeedback(null), 4000);
    } finally {
      setIsDeleting(false);
      setShowMenu(false);
      setConfirmDeleteStep(false);
    }
  };

  const totalReactions = reactions.likes + reactions.loves + reactions.prays;

  const getGroupName = (gId: number | null) => {
    if (!gId) return 'عام لجميع الفرق';
    if (gId === 1) return 'الفرقة الأولى';
    if (gId === 2) return 'الفرقة الثانية';
    return 'الفرقة الثالثة';
  };

  return (
    <article
      className="rounded-3xl border border-line/80 bg-canvas overflow-hidden shadow-xl transition-all duration-300 hover:border-gold/30"
      dir="rtl"
    >
      {/* Header: Author & Metadata */}
      <div className="p-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            onClick={() => onOpenProfile(post.author_id, post.author?.role_id || 'trainee')}
            className="relative w-11 h-11 rounded-full bg-gradient-to-tr from-gold to-warning text-content flex items-center justify-center font-black text-sm shadow-md overflow-hidden ring-2 ring-gold/40 hover:scale-105 transition-transform shrink-0"
          >
            {post.author?.avatar_url ? (
              <Avatar src={post.author.avatar_url} name={post.author.full_name} size={44} />
            ) : (
              post.author?.full_name?.charAt(0) || 'ك'
            )}
          </button>
          <div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => onOpenProfile(post.author_id, post.author?.role_id || 'trainee')}
                className="font-black text-sm text-content hover:text-gold transition-colors"
              >
                {post.author?.full_name || 'مستخدم مجهول'}
              </button>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-nav/80 text-content-secondary border border-line">
                {post.author?.role_id === 'admin'
                  ? 'مسؤول'
                  : post.author?.role_id === 'supervisor'
                  ? 'مشرف عام'
                  : post.author?.role_id === 'servant'
                  ? 'خادم'
                  : post.author?.role_id === 'secretariat'
                  ? 'سكرتارية'
                  : 'طالب'}
              </span>
            </div>
            <div className="flex items-center gap-2 text-[11px] text-content-muted mt-0.5">
              <span>{new Date(post.created_at).toLocaleDateString('ar-EG', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
              <span>•</span>
              <span className="text-gold font-bold">{getGroupName(post.group_id)}</span>
            </div>
          </div>
        </div>

        {/* Actions Dropdown */}
        {canDelete && (
          <div className="relative">
            <button
              onClick={() => setShowMenu(!showMenu)}
              className="p-2 rounded-xl text-content-muted hover:text-content hover:bg-nav transition-colors"
            >
              <MoreHorizontal className="w-5 h-5" />
            </button>
            {showMenu && (
              <div className="absolute left-0 mt-1 w-36 rounded-2xl bg-canvas border border-line shadow-xl p-1.5 z-30 animate-scale-in">
                <button
                  onClick={handleDeletePost}
                  disabled={isDeleting}
                  className={`w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold transition-colors ${
                    confirmDeleteStep
                      ? 'bg-danger text-content font-black'
                      : 'text-danger hover:bg-danger/10'
                  }`}
                >
                  <Trash2 className="w-4 h-4" />
                  <span>{confirmDeleteStep ? 'تأكيد الحذف؟' : 'حذف المنشور'}</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Content Text */}
      {post.content && (
        <div className="px-4 pb-2 text-sm leading-relaxed text-content whitespace-pre-line select-text">
          {post.content}
        </div>
      )}

      {/* Media Images Collage */}
      {post.images && post.images.length > 0 && (
        <div className="px-4">
          <MediaCollage images={post.images} />
        </div>
      )}

      {/* Reaction Counts Summary */}
      {totalReactions > 0 && (
        <div className="px-4 py-2 flex items-center justify-between text-xs text-content-muted border-t border-line/40">
          <div className="flex items-center gap-1.5">
            <span className="flex -space-x-1 space-x-reverse">
              {reactions.loves > 0 && <span className="p-0.5 rounded-full bg-danger text-[10px]">❤️</span>}
              {reactions.prays > 0 && <span className="p-0.5 rounded-full bg-warning text-[10px]">🙏</span>}
              {reactions.likes > 0 && <span className="p-0.5 rounded-full bg-info text-[10px]">👍</span>}
            </span>
            <span className="font-bold text-content-secondary">{totalReactions}</span>
          </div>
          <button
            onClick={() => setShowComments(!showComments)}
            className="hover:text-gold transition-colors"
          >
            {comments.length} تعليق
          </button>
        </div>
      )}

      {/* Social Interactive Action Bar */}
      <div className="px-2 py-1.5 border-t border-line/80 grid grid-cols-3 gap-1 bg-canvas/50">
        <button
          onClick={() => handleToggleReaction(reactions.userReaction || 'LOVE')}
          className={`flex items-center justify-center gap-2 py-2 rounded-2xl text-xs font-bold transition-all ${
            reactions.userReaction
              ? 'text-danger bg-danger/10 border border-danger/20'
              : 'text-content-muted hover:text-content hover:bg-nav/50'
          }`}
        >
          <Heart className={`w-4 h-4 ${reactions.userReaction ? 'fill-current' : ''}`} />
          <span>تفاعل</span>
        </button>

        <button
          onClick={() => setShowComments(!showComments)}
          className="flex items-center justify-center gap-2 py-2 rounded-2xl text-xs font-bold text-content-muted hover:text-content hover:bg-nav/50 transition-all"
        >
          <MessageCircle className="w-4 h-4" />
          <span>تعليق</span>
        </button>

        <button
          onClick={async () => {
            const canonicalUrl = DeepLinkService.buildCanonicalUrl('POST', post.id);
            const result = await ShareService.share({
              title: 'منشور من مدرسة الكاروز',
              text: post.content,
              url: canonicalUrl,
            });
            if (result.completed) {
              setShareFeedback(result.message || 'تم نسخ الرابط بنجاح');
              setTimeout(() => setShareFeedback(null), 3000);
            } else if (result.message) {
              setShareFeedback(result.message);
              setTimeout(() => setShareFeedback(null), 3000);
            }
          }}
          className="flex items-center justify-center gap-2 py-2 rounded-2xl text-xs font-bold text-content-muted hover:text-content hover:bg-nav/50 transition-all"
        >
          <Share2 className="w-4 h-4" />
          <span>مشاركة</span>
        </button>
      </div>

      {shareFeedback && (
        <div className="px-4 py-1.5 bg-gold/15 border-t border-gold/30 text-gold text-[11px] font-bold text-center transition-all animate-fade-in">
          {shareFeedback}
        </div>
      )}

      {/* Collapsible Comments Section */}
      {showComments && (
        <div className="p-4 border-t border-line/80 bg-canvas/80 space-y-3">
          {/* Add Comment Input */}
          <form onSubmit={handleAddComment} className="flex items-center gap-2">
            <input
              type="text"
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              placeholder="اكتب تعليقًا مباركًا..."
              className="flex-1 bg-canvas border border-line rounded-2xl px-4 py-2 text-xs text-content placeholder-content-muted focus:outline-none focus:border-gold/50"
            />
            <button
              type="submit"
              disabled={!commentText.trim() || isSubmittingComment}
              aria-label="إرسال التعليق"
              title="إرسال التعليق"
              className="p-2.5 rounded-2xl bg-gold text-brand-on hover:bg-warning disabled:opacity-50 transition-all shadow-md"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>

          {/* Comments List */}
          <div className="space-y-2 pt-2">
            {comments.map((c) => {
              const canDeleteComment =
                currentUser?.role_id === 'admin' ||
                currentUser?.id === c.author_id ||
                currentUser?.id === post.author_id;
              return (
                <div key={c.id} className="flex items-start gap-2.5 bg-canvas p-3 rounded-2xl border border-line/60">
                  <div className="w-7 h-7 rounded-full bg-gradient-to-tr from-gold to-warning text-content flex items-center justify-center font-bold text-[10px] shrink-0 overflow-hidden">
                    {c.author?.avatar_url ? (
                      <Avatar src={c.author.avatar_url} name={c.author.full_name} size={28} />
                    ) : (
                      c.author?.full_name?.charAt(0) || 'م'
                    )}
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-content">{c.author?.full_name}</span>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] text-content-muted">
                          {new Date(c.created_at).toLocaleDateString('ar-EG')}
                        </span>
                        {canDeleteComment && (
                          <button
                            type="button"
                            onClick={() => handleDeleteComment(c.id)}
                            disabled={deletingCommentId === c.id}
                            aria-label="حذف التعليق"
                            title="حذف التعليق"
                            className="text-content-muted hover:text-danger transition-colors disabled:opacity-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="text-xs text-content-secondary mt-1 leading-relaxed">
                      {c.content || c.comment_text}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </article>
  );
}
