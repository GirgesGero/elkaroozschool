-- Stage 6: Allow public (anon) access to read-only Bible & Encyclopedia RPCs per SRS 3.1
GRANT EXECUTE ON FUNCTION public.get_chapter_verses_with_words(integer, integer) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_word_details(bigint) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.search_bible_content(text, integer) TO anon, authenticated, service_role;
