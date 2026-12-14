Previous deployed download-counts (version 2): POST accepted any key (<=200 chars) with no existence check and no rate limit,
then called rpc/increment_download_count. To roll back, redeploy the version-2 source from Supabase history or from git history of this commit's parent.
