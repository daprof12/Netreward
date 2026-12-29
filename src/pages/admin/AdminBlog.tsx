import { ModalFrame } from '@/components/ui/Modal';
import { confirmAction } from '@/lib/confirm';
import { useState, useEffect, useCallback } from 'react';
import { AnimatePresence } from 'framer-motion';
import {
  FileText, Plus, Search, X, Image as ImageIcon, CheckCircle,
  XCircle, Edit2, Trash2, Eye, Play, Pause, Calendar, Link as LinkIcon
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useToastStore } from '@/stores/useToastStore';
import { useAuthStore } from '@/stores/useAuthStore';
import ReactQuill from 'react-quill-new';
import 'react-quill-new/dist/quill.snow.css';

interface BlogPost {
  id: string;
  title: string;
  slug: string;
  content: string;
  excerpt: string;
  cover_image_url: string;
  author_id: string;
  status: string;
  is_featured: boolean;
  published_at: string | null;
  created_at: string;
  updated_at: string;
}

/** The database changes nothing, without an error, when the account may not do it. */
const NOT_SAVED = 'Nothing was changed. Your account needs the Blog area, or your sign-in has ended.';

export default function AdminBlog() {
  const { showToast } = useToastStore();
  const { user } = useAuthStore();
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editingPost, setEditingPost] = useState<BlogPost | null>(null);
  
  // Form state
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [excerpt, setExcerpt] = useState('');
  const [content, setContent] = useState('');
  const [coverImage, setCoverImage] = useState('');
  const [isFeatured, setIsFeatured] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  const fetchPosts = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('blog_posts')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;
      setPosts(data || []);
    } catch (err) {
      console.error('Failed to fetch posts:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchPosts(); }, [fetchPosts]);

  // Auto-generate slug from title if not manually edited
  const handleTitleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newTitle = e.target.value;
    setTitle(newTitle);
    if (!editingPost) {
      setSlug(newTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)+/g, ''));
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const ext = file.name.split('.').pop();
      const fileName = `covers/${Date.now()}_${Math.random().toString(36).slice(2)}.${ext}`;
      const { error } = await supabase.storage.from('blog-assets').upload(fileName, file);
      if (error) throw error;
      const { data } = supabase.storage.from('blog-assets').getPublicUrl(fileName);
      setCoverImage(data.publicUrl);
    } catch (err) {
      console.error('Upload failed:', err);
      showToast('The picture could not be uploaded. Try a smaller one.', 'danger');
    } finally {
      setUploading(false);
    }
  };

  const resetForm = () => {
    setTitle('');
    setSlug('');
    setExcerpt('');
    setContent('');
    setCoverImage('');
    setIsFeatured(false);
    setEditingPost(null);
  };

  const openEditModal = (post: BlogPost) => {
    setEditingPost(post);
    setTitle(post.title);
    setSlug(post.slug);
    setExcerpt(post.excerpt || '');
    setContent(post.content || '');
    setCoverImage(post.cover_image_url || '');
    setIsFeatured(post.is_featured || false);
    setShowModal(true);
  };

  const handleSave = async (status: 'draft' | 'published') => {
    if (!title || !slug || !content) return;
    setSaving(true);
    try {
      const payload = {
        title,
        slug,
        excerpt,
        content,
        cover_image_url: coverImage,
        is_featured: isFeatured,
        status,
        published_at: status === 'published' ? new Date().toISOString() : null,
      };

      if (editingPost) {
        // If it's already published, don't update published_at unless it's null
        if (editingPost.status === 'published' && status === 'published') {
          delete (payload as any).published_at;
        }
        const { data, error } = await supabase.from('blog_posts').update(payload).eq('id', editingPost.id).select('id');
        if (error) throw error;
        if (!data.length) throw new Error(NOT_SAVED);
      } else {
        const { error } = await supabase.from('blog_posts').insert({
          ...payload,
          author_id: user?.id,
        });
        if (error) throw error;
      }

      showToast(status === 'published' ? 'Published. It is on the website now.' : 'Saved as a draft. It is not on the website.', 'success');
      resetForm();
      setShowModal(false);
      fetchPosts();
    } catch (err: any) {
      showToast(err.code === '23505' ? 'Another post already uses this address (slug).' : err.message || 'Could not save the post', 'danger');
    } finally {
      setSaving(false);
    }
  };

  const deletePost = async (id: string) => {
    if (!(await confirmAction({ title: 'Delete this post?', message: 'It disappears from the website. This cannot be undone.', confirmLabel: 'Delete', danger: true }))) return;
    try {
      const { data, error } = await supabase.from('blog_posts').delete().eq('id', id).select('id');
      if (error) throw error;
      if (!data.length) throw new Error(NOT_SAVED);
      fetchPosts();
    } catch (err: any) {
      showToast(err.message || 'Could not delete the post', 'danger');
    }
  };

  const toggleStatus = async (post: BlogPost) => {
    try {
      const newStatus = post.status === 'published' ? 'draft' : 'published';
      const payload = { 
        status: newStatus,
        published_at: newStatus === 'published' && !post.published_at ? new Date().toISOString() : post.published_at
      };
      const { data, error } = await supabase.from('blog_posts').update(payload).eq('id', post.id).select('id');
      if (error) throw error;
      if (!data.length) throw new Error(NOT_SAVED);
      showToast(newStatus === 'published' ? 'Published. It is on the website now.' : 'Taken off the website.', 'success');
      fetchPosts();
    } catch (err: any) {
      showToast(err.message || 'Could not change the status', 'danger');
    }
  };

  const filteredPosts = posts.filter(p => p.title.toLowerCase().includes(searchQuery.toLowerCase()));

  const modules = {
    toolbar: [
      [{ 'header': [1, 2, 3, false] }],
      ['bold', 'italic', 'underline', 'strike', 'blockquote'],
      [{'list': 'ordered'}, {'list': 'bullet'}, {'indent': '-1'}, {'indent': '+1'}],
      ['link', 'image'],
      ['clean']
    ],
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-text-primary flex items-center gap-3">
            <FileText className="text-accent-primary" size={28} /> Blog CMS
          </h1>
          <p className="text-sm text-text-secondary mt-1">Manage articles and announcements</p>
        </div>
        <button
          onClick={() => { resetForm(); setShowModal(true); }}
          className="flex items-center gap-2 bg-accent-primary text-white px-5 py-2.5 rounded-xl font-bold text-sm hover:bg-accent-hover transition-all active:scale-95 shadow-lg shadow-accent-glow"
        >
          <Plus size={18} /> New Post
        </button>
      </div>

      {/* Filters */}
      <div className="relative max-w-md">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary" />
        <input
          type="text"
          placeholder="Search posts..."
          value={searchQuery}
          onChange={e => setSearchQuery(e.target.value)}
          className="w-full pl-10 pr-4 py-2.5 bg-bg-card border border-border rounded-xl text-sm text-text-primary placeholder:text-text-secondary focus:outline-none focus:ring-2 focus:ring-accent-primary/40"
        />
      </div>

      {/* Table */}
      <div className="bg-bg-card border border-border rounded-2xl overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-text-secondary">Loading posts...</div>
        ) : filteredPosts.length === 0 ? (
          <div className="p-12 text-center">
            <FileText size={48} className="mx-auto mb-4 text-text-secondary/30" />
            <p className="text-text-secondary font-medium">No posts found</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-bg-secondary/50 border-b border-border">
                  <th className="text-left px-4 py-3 font-bold text-text-secondary text-xs uppercase tracking-wider">Post</th>
                  <th className="text-left px-4 py-3 font-bold text-text-secondary text-xs uppercase tracking-wider">Status</th>
                  <th className="text-left px-4 py-3 font-bold text-text-secondary text-xs uppercase tracking-wider">Date</th>
                  <th className="text-right px-4 py-3 font-bold text-text-secondary text-xs uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredPosts.map(post => (
                  <tr key={post.id} className="hover:bg-bg-secondary/30 transition-colors">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        {post.cover_image_url ? (
                          <img src={post.cover_image_url} alt="" className="w-12 h-12 rounded-lg object-cover" />
                        ) : (
                          <div className="w-12 h-12 rounded-lg bg-bg-secondary flex items-center justify-center">
                            <ImageIcon size={20} className="text-text-secondary" />
                          </div>
                        )}
                        <div>
                          <div className="flex items-center gap-2">
                            <p className="font-bold text-text-primary line-clamp-1">{post.title}</p>
                            {post.is_featured && (
                              <span className="px-1.5 py-0.5 bg-yellow-500/20 text-yellow-500 text-[10px] font-bold uppercase rounded-md">Featured</span>
                            )}
                          </div>
                          <p className="text-xs text-text-secondary">/{post.slug}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`px-2.5 py-1 rounded-lg text-xs font-bold uppercase ${
                        post.status === 'published' ? 'bg-emerald-500/20 text-emerald-500' : 'bg-gray-500/20 text-gray-400'
                      }`}>
                        {post.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-text-secondary">
                      {post.published_at ? new Date(post.published_at).toLocaleDateString() : '—'}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <button onClick={() => openEditModal(post)} className="p-1.5 rounded-lg hover:bg-bg-secondary text-text-secondary hover:text-text-primary transition-colors" title="Edit">
                          <Edit2 size={16} />
                        </button>
                        <button onClick={() => toggleStatus(post)} className="p-1.5 rounded-lg hover:bg-bg-secondary text-text-secondary hover:text-text-primary transition-colors" title={post.status === 'published' ? 'Unpublish' : 'Publish'}>
                          {post.status === 'published' ? <Pause size={16} /> : <Play size={16} />}
                        </button>
                        <button onClick={() => deletePost(post.id)} className="p-1.5 rounded-lg hover:bg-red-500/10 text-text-secondary hover:text-red-500 transition-colors" title="Delete">
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ========= EDIT MODAL ========= */}
      <AnimatePresence>
        {showModal && (
          <ModalFrame onClose={() => setShowModal(false)} position="center" className="relative w-full max-w-[900px] max-h-[90vh] bg-bg-card border border-border rounded-2xl shadow-2xl overflow-y-auto flex flex-col">
              <div className="sticky top-0 bg-bg-card/95 backdrop-blur-sm border-b border-border px-6 py-4 flex items-center justify-between z-10 shrink-0">
                <h2 className="text-lg font-black text-text-primary">
                  {editingPost ? 'Edit Post' : 'New Post'}
                </h2>
                <button aria-label="Close" onClick={() => setShowModal(false)} className="p-2 rounded-xl hover:bg-bg-secondary text-text-secondary transition-colors">
                  <X size={18} />
                </button>
              </div>

              <div className="p-6 space-y-5 flex-1 flex flex-col">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                  <div className="md:col-span-2 space-y-5">
                    {/* Title */}
                    <div>
                      <label className="block text-xs font-bold text-text-secondary uppercase tracking-wider mb-1.5">Title *</label>
                      <input aria-label="Title"
                        type="text" value={title} onChange={handleTitleChange}
                        placeholder="Post title"
                        className="w-full px-4 py-2.5 bg-bg-secondary border border-border rounded-xl text-sm text-text-primary placeholder:text-text-secondary/50 focus:outline-none focus:ring-2 focus:ring-accent-primary/40"
                      />
                    </div>

                    {/* Slug */}
                    <div>
                      <label className="block text-xs font-bold text-text-secondary uppercase tracking-wider mb-1.5">Slug *</label>
                      <div className="flex gap-2">
                        <span className="flex items-center px-3 bg-bg-secondary border border-border rounded-xl text-sm text-text-secondary shrink-0">
                          /blog/
                        </span>
                        <input aria-label="Slug"
                          type="text" value={slug} onChange={e => setSlug(e.target.value)}
                          placeholder="post-slug"
                          className="flex-1 px-4 py-2.5 bg-bg-secondary border border-border rounded-xl text-sm text-text-primary placeholder:text-text-secondary/50 focus:outline-none focus:ring-2 focus:ring-accent-primary/40"
                        />
                      </div>
                    </div>

                    {/* Excerpt */}
                    <div>
                      <label className="block text-xs font-bold text-text-secondary uppercase tracking-wider mb-1.5">Excerpt</label>
                      <textarea aria-label="Excerpt"
                        value={excerpt} onChange={e => setExcerpt(e.target.value)}
                        rows={2} placeholder="Short summary..."
                        className="w-full px-4 py-2.5 bg-bg-secondary border border-border rounded-xl text-sm text-text-primary placeholder:text-text-secondary/50 focus:outline-none focus:ring-2 focus:ring-accent-primary/40 resize-none"
                      />
                    </div>
                  </div>

                  <div className="space-y-5">
                    {/* Cover Image */}
                    <div>
                      <label className="block text-xs font-bold text-text-secondary uppercase tracking-wider mb-1.5">Cover Image</label>
                      {coverImage ? (
                        <div className="relative group">
                          <img src={coverImage} alt="Cover" className="w-full aspect-video object-cover rounded-xl border border-border" />
                          <button aria-label="Remove" onClick={() => setCoverImage('')} className="absolute top-2 right-2 p-1.5 rounded-lg bg-black/60 text-white opacity-0 group-hover:opacity-100 transition-opacity">
                            <X size={14} />
                          </button>
                        </div>
                      ) : (
                        <label className="flex flex-col items-center justify-center gap-2 aspect-video border-2 border-dashed border-border rounded-xl cursor-pointer hover:border-accent-primary/50 transition-colors bg-bg-secondary">
                          {uploading ? (
                            <span className="text-xs text-text-secondary">Uploading...</span>
                          ) : (
                            <>
                              <ImageIcon size={24} className="text-text-secondary" />
                              <span className="text-xs text-text-secondary">Upload cover</span>
                            </>
                          )}
                          <input type="file" accept="image/*" className="hidden" onChange={handleFileUpload} />
                        </label>
                      )}
                    </div>
                    
                    {/* Featured Toggle */}
                    <div className="pt-2">
                      <label className="flex items-center gap-3 cursor-pointer">
                        <div className="relative">
                          <input 
                            type="checkbox" 
                            className="sr-only peer" 
                            checked={isFeatured}
                            onChange={(e) => setIsFeatured(e.target.checked)}
                          />
                          <div className="w-11 h-6 bg-bg-secondary border border-border peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-text-secondary peer-checked:after:bg-bg-primary after:border-text-secondary after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-accent-primary peer-checked:border-accent-primary"></div>
                        </div>
                        <div>
                          <span className="text-sm font-bold text-text-primary block">Featured Post</span>
                          <span className="text-xs text-text-secondary">Display this post prominently at the top of the blog</span>
                        </div>
                      </label>
                    </div>
                  </div>
                </div>

                {/* Rich Text Editor */}
                <div className="flex-1 min-h-[300px] flex flex-col">
                  <label className="block text-xs font-bold text-text-secondary uppercase tracking-wider mb-1.5">Content *</label>
                  <div className="bg-bg-secondary border border-border rounded-xl overflow-hidden flex-1 text-text-primary [&_.ql-toolbar]:border-none [&_.ql-toolbar]:border-b [&_.ql-toolbar]:border-border [&_.ql-toolbar]:bg-bg-card [&_.ql-container]:border-none [&_.ql-editor]:min-h-[250px] [&_.ql-editor]:text-sm">
                    <ReactQuill 
                      theme="snow" 
                      value={content} 
                      onChange={setContent} 
                      modules={modules}
                      className="h-full"
                    />
                  </div>
                </div>

                {/* Actions */}
                <div className="flex gap-3 pt-4 shrink-0">
                  <button onClick={() => setShowModal(false)} className="px-6 py-2.5 bg-bg-secondary border border-border rounded-xl text-sm font-bold text-text-secondary hover:text-text-primary transition-colors">
                    Cancel
                  </button>
                  <div className="flex-1" />
                  <button
                    onClick={() => handleSave('draft')}
                    disabled={saving || !title || !slug || !content}
                    className="px-6 py-2.5 bg-bg-secondary border border-border rounded-xl text-sm font-bold text-text-primary hover:bg-bg-card disabled:opacity-50 transition-all"
                  >
                    Save Draft
                  </button>
                  <button
                    onClick={() => handleSave('published')}
                    disabled={saving || !title || !slug || !content}
                    className="px-6 py-2.5 bg-accent-primary text-white rounded-xl text-sm font-bold hover:bg-accent-hover disabled:opacity-50 transition-all shadow-lg shadow-accent-glow"
                  >
                    {saving ? 'Publishing...' : 'Publish Post'}
                  </button>
                </div>
              </div>
            </ModalFrame>
        )}
      </AnimatePresence>
    </div>
  );
}
