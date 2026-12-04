
import { useState, useEffect, useCallback } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  Search as SearchIcon,
  Users,
  FileText,
  UserRound,
} from "lucide-react";

import Sidebar from "../components/layout/Sidebar.jsx";
import Navbar from "../components/layout/Navbar.jsx";
import { supabase } from "../services/supabase.js";
import { useAuth } from "../context/AuthContext.jsx";

import "../styles/search.css";

function Search() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [searchTerm, setSearchTerm] = useState("");
  const [activeTab, setActiveTab] = useState("all");
  const [people, setPeople] = useState([]);
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState("");

  const runSearch = useCallback(async (term) => {
    if (!term.trim()) {
      setPeople([]);
      setPosts([]);
      setSearched(false);
      setError("Enter a name, username, or post keyword.");
      return;
    }

    setLoading(true);
    setSearched(true);
    setError("");

    const shouldSearchPeople =
      activeTab === "all" || activeTab === "people";

    const shouldSearchPosts =
      activeTab === "all" || activeTab === "posts";

    try {
      let peopleResults = [];
      let postResults = [];

      if (shouldSearchPeople) {
        const [nameResult, usernameResult] = await Promise.all([
          supabase
            .from("profiles")
            .select("id, full_name, username, bio, avatar_url")
            .ilike("full_name", `%${term}%`)
            .limit(30),

          supabase
            .from("profiles")
            .select("id, full_name, username, bio, avatar_url")
            .ilike("username", `%${term}%`)
            .limit(30),
        ]);

        if (nameResult.error) throw nameResult.error;
        if (usernameResult.error) throw usernameResult.error;

        const combinedPeople = [
          ...(nameResult.data || []),
          ...(usernameResult.data || []),
        ];

        const uniquePeople = new Map();

        combinedPeople.forEach((person) => {
          if (person.id !== user?.id) {
            uniquePeople.set(person.id, person);
          }
        });

        peopleResults = Array.from(uniquePeople.values());
      }

      if (shouldSearchPosts) {
        const { data, error: postError } = await supabase
          .from("posts")
          .select(
            "id, user_id, author_name, content, image_url, created_at"
          )
          .ilike("content", `%${term}%`)
          .order("created_at", { ascending: false })
          .limit(30);

        if (postError) throw postError;

        postResults = data || [];
      }

      setPeople(peopleResults);
      setPosts(postResults);
    } catch (searchError) {
      console.error("Search error:", searchError.message);
      setError("Something went wrong while searching. Please try again.");
      setPeople([]);
      setPosts([]);
    } finally {
      setLoading(false);
    }
  }, [activeTab, user?.id]);

  useEffect(() => {
    const query = searchParams.get("q");

    if (query) {
      setSearchTerm(query);
      runSearch(query.trim());
    }
  }, [searchParams, runSearch]);

  const handleSearch = async (event) => {
    event.preventDefault();
    runSearch(searchTerm.trim());
  };

  const openProfile = (personId) => {
    navigate(`/profile/${personId}`);
  };

  const formatDate = (date) => {
    return new Date(date).toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  };

  const showPeople =
    activeTab === "all" || activeTab === "people";

  const showPosts =
    activeTab === "all" || activeTab === "posts";

  const hasResults =
    (showPeople && people.length > 0) ||
    (showPosts && posts.length > 0);

  return (
    <div className="dashboard-layout">
      <Sidebar />

      <main className="dashboard-main">
        <Navbar />

        <div className="search-page">
          <div className="search-page-heading">
            <h1>Search Connectly</h1>
            <p>Find people and discover posts.</p>
          </div>

          <form
            className="search-form"
            onSubmit={handleSearch}
          >
            <SearchIcon size={21} />

            <input
              type="text"
              placeholder="Search by name, username, or post..."
              value={searchTerm}
              onChange={(event) =>
                setSearchTerm(event.target.value)
              }
            />

            <button type="submit" disabled={loading}>
              {loading ? "Searching..." : "Search"}
            </button>
          </form>

          <div className="search-tabs">
            <button
              type="button"
              className={activeTab === "all" ? "active" : ""}
              onClick={() => setActiveTab("all")}
            >
              All
            </button>

            <button
              type="button"
              className={activeTab === "people" ? "active" : ""}
              onClick={() => setActiveTab("people")}
            >
              <Users size={16} />
              People
            </button>

            <button
              type="button"
              className={activeTab === "posts" ? "active" : ""}
              onClick={() => setActiveTab("posts")}
            >
              <FileText size={16} />
              Posts
            </button>
          </div>

          {error && (
            <div className="search-error">
              {error}
            </div>
          )}

          {loading && (
            <div className="search-empty">
              Searching Connectly...
            </div>
          )}

          {!loading && searched && !error && !hasResults && (
            <div className="search-empty">
              <SearchIcon size={35} />
              <h3>No results found</h3>
              <p>Try another name, username, or keyword.</p>
            </div>
          )}

          {!loading && searched && hasResults && (
            <div className="search-results">
              {showPeople && people.length > 0 && (
                <section className="search-section">
                  <h2>
                    <Users size={19} />
                    People
                  </h2>

                  <div className="search-people-list">
                    {people.map((person) => (
                      <article
                        className="search-person-card"
                        key={person.id}
                        onClick={() => openProfile(person.id)}
                        onKeyDown={(event) => {
                          if (
                            event.key === "Enter" ||
                            event.key === " "
                          ) {
                            event.preventDefault();
                            openProfile(person.id);
                          }
                        }}
                        role="button"
                        tabIndex={0}
                      >
                        {person.avatar_url ? (
                          <img
                            src={person.avatar_url}
                            alt={person.full_name || "User"}
                            className="search-person-avatar"
                          />
                        ) : (
                          <div className="search-person-avatar search-avatar-fallback">
                            <UserRound size={25} />
                          </div>
                        )}

                        <div className="search-person-info">
                          <h3>
                            {person.full_name ||
                              person.username ||
                              "Connectly User"}
                          </h3>

                          {person.username && (
                            <span>@{person.username}</span>
                          )}

                          {person.bio && (
                            <p>{person.bio}</p>
                          )}
                        </div>

                        <span className="search-view-profile">
                          View Profile
                        </span>
                      </article>
                    ))}
                  </div>
                </section>
              )}

              {showPosts && posts.length > 0 && (
                <section className="search-section">
                  <h2>
                    <FileText size={19} />
                    Posts
                  </h2>

                  <div className="search-posts-list">
                    {posts.map((post) => (
                      <article
                        className="search-post-card"
                        key={post.id}
                      >
                        <div className="search-post-header">
                          <div className="search-post-avatar">
                            <UserRound size={19} />
                          </div>

                          <div>
                            <h3>{post.author_name}</h3>
                            <span>
                              {formatDate(post.created_at)}
                            </span>
                          </div>
                        </div>

                        <p>{post.content}</p>

                        {post.image_url && (
                          <img
                            src={post.image_url}
                            alt="Post"
                            className="search-post-image"
                          />
                        )}

                        <button
                          type="button"
                          className="search-post-author-link"
                          onClick={() =>
                            openProfile(post.user_id)
                          }
                        >
                          View author's profile
                        </button>
                      </article>
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}

          {!searched && !loading && (
            <div className="search-empty">
              <SearchIcon size={35} />
              <h3>Discover Connectly</h3>
              <p>Search for people or find posts by keyword.</p>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

export default Search;
