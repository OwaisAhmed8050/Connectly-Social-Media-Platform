
import { useEffect, useState } from "react";
import {
  Search,
  UserPlus,
  UserCheck,
  UserX,
  Check,
  X,
  Users,
} from "lucide-react";

import { supabase } from "../services/supabase.js";
import { ensureProfileName } from "../services/profileService.js";
import { useAuth } from "../context/useAuth.js";
import Sidebar from "../components/layout/Sidebar.jsx";
import Navbar from "../components/layout/Navbar.jsx";
import "../styles/friends.css";

function Friends() {
  const { user } = useAuth();

  const [searchTerm, setSearchTerm] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [requests, setRequests] = useState([]);
  const [sentRequests, setSentRequests] = useState([]);
  const [friends, setFriends] = useState([]);
  const [profiles, setProfiles] = useState({});

  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [message, setMessage] = useState("");
  const [activeTab, setActiveTab] = useState("friends");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!user) return;

    let active = true;

    const loadFriendsData = async () => {
      const { data, error } = await supabase
        .from("friend_requests")
        .select("*")
        .or(
          `requester_id.eq.${user.id},recipient_id.eq.${user.id}`
        );

      if (!active) return;

      if (error) {
        console.error("Friends loading error:", error.message);
        setMessage("Unable to load friends. Check database policies.");
        setLoading(false);
        return;
      }

      const allRequests = data || [];

      const incoming = allRequests.filter(
        (item) =>
          item.recipient_id === user.id &&
          item.status === "pending"
      );

      const outgoing = allRequests.filter(
        (item) =>
          item.requester_id === user.id &&
          item.status === "pending"
      );

      const accepted = allRequests.filter(
        (item) => item.status === "accepted"
      );

      const friendIds = accepted.map((item) =>
        item.requester_id === user.id
          ? item.recipient_id
          : item.requester_id
      );

      const otherIds = [
        ...new Set([
          ...incoming.map((item) => item.requester_id),
          ...outgoing.map((item) => item.recipient_id),
          ...friendIds,
        ]),
      ];

      let profileMap = {};

      if (otherIds.length > 0) {
        const { data: profileData, error: profileError } =
          await supabase
            .from("profiles")
            .select("id, full_name, username, avatar_url")
            .in("id", otherIds);

        if (!active) return;

        if (profileError) {
          console.error("Profile loading error:", profileError.message);
        } else {
          (profileData || []).forEach((profile) => {
            profileMap[profile.id] = profile;
          });
        }
      }

      setProfiles(profileMap);
      setRequests(incoming);
      setSentRequests(outgoing);
      setFriends(friendIds);
      setLoading(false);
    };

    loadFriendsData();

    return () => {
      active = false;
    };
  }, [user, reloadKey]);

  const searchUsers = async (event) => {
    event.preventDefault();

    const term = searchTerm.trim();

    if (!term) {
      setSearchResults([]);
      return;
    }

    setSearching(true);
    setMessage("");

    const [nameResult, usernameResult] = await Promise.all([
      supabase
        .from("profiles")
        .select("id, full_name, username, avatar_url")
        .ilike("full_name", `%${term}%`)
        .limit(20),

      supabase
        .from("profiles")
        .select("id, full_name, username, avatar_url")
        .ilike("username", `%${term}%`)
        .limit(20),
    ]);

    if (nameResult.error || usernameResult.error) {
      console.error(
        "User search error:",
        nameResult.error || usernameResult.error
      );

      setMessage("Unable to search users.");
      setSearchResults([]);
    } else {
      const combined = [
        ...(nameResult.data || []),
        ...(usernameResult.data || []),
      ];

      const uniqueProfiles = [
        ...new Map(
          combined.map((item) => [item.id, item])
        ).values(),
      ].filter((profile) => profile.id !== user.id);

      setSearchResults(uniqueProfiles);
    }

    setSearching(false);
  };

  const sendRequest = async (recipientId) => {
    setMessage("");

    try {
      await ensureProfileName(user);
    } catch (error) {
      console.error("Profile initialization error:", error.message);
      setMessage("Unable to prepare your profile for a friend request.");
      return;
    }

    const { error } = await supabase
      .from("friend_requests")
      .insert({
        requester_id: user.id,
        recipient_id: recipientId,
        status: "pending",
      });

    if (error) {
      console.error("Send request error:", error.message);

      setMessage(
        error.code === "23505"
          ? "A request already exists between these users."
          : "Unable to send friend request."
      );

      return;
    }

    setMessage("Friend request sent successfully!");
    setLoading(true);
    setReloadKey((previous) => previous + 1);
  };

  const acceptRequest = async (requestId) => {
    setMessage("");

    const { error } = await supabase
      .from("friend_requests")
      .update({ status: "accepted" })
      .eq("id", requestId);

    if (error) {
      console.error("Accept request error:", error.message);
      setMessage("Unable to accept request.");
      return;
    }

    setMessage("Friend request accepted!");
    setLoading(true);
    setReloadKey((previous) => previous + 1);
  };

  const removeRequest = async (requestId) => {
    const { error } = await supabase
      .from("friend_requests")
      .delete()
      .eq("id", requestId);

    if (error) {
      console.error("Remove request error:", error.message);
      setMessage("Unable to remove request.");
      return false;
    }

    setLoading(true);
    setReloadKey((previous) => previous + 1);
    return true;
  };

  const removeFriend = async (friendId) => {
    setMessage("");

    const { data: relation, error } = await supabase
      .from("friend_requests")
      .select("id")
      .eq("status", "accepted")
      .or(
        `and(requester_id.eq.${user.id},recipient_id.eq.${friendId}),and(requester_id.eq.${friendId},recipient_id.eq.${user.id})`
      )
      .maybeSingle();

    if (error || !relation) {
      console.error("Find friendship error:", error?.message);
      setMessage("Unable to find this friendship.");
      return;
    }

    const success = await removeRequest(relation.id);

    if (success) {
      setMessage("Friend removed successfully.");
    }
  };

  const getProfile = (id) => profiles[id] || {};

  const isConnected = (profileId) => {
    return (
      friends.includes(profileId) ||
      requests.some(
        (item) => item.requester_id === profileId
      ) ||
      sentRequests.some(
        (item) => item.recipient_id === profileId
      )
    );
  };

  const renderProfile = (profile, actions) => {
    const name = profile.full_name || "Connectly User";

    return (
      <div className="friend-card" key={profile.id}>
        <div className="friend-avatar">
          {profile.avatar_url ? (
            <img src={profile.avatar_url} alt={name} />
          ) : (
            name.charAt(0).toUpperCase()
          )}
        </div>

        <div className="friend-details">
          <h3>{name}</h3>
          <span>
            {profile.username
              ? `@${profile.username}`
              : "Connectly member"}
          </span>
        </div>

        <div className="friend-actions">{actions}</div>
      </div>
    );
  };

  return (
    <div className="dashboard-layout">
      <Sidebar />

      <div className="dashboard-content">
        <Navbar />

        <main className="dashboard-main friends-main">
          <div className="friends-heading">
            <h1>Friends</h1>
            <p>Find people and build your Connectly community.</p>
          </div>

          <form className="friends-search" onSubmit={searchUsers}>
            <Search size={20} />

            <input
              type="text"
              placeholder="Search by name or username..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />

            <button type="submit" disabled={searching}>
              {searching ? "Searching..." : "Search"}
            </button>
          </form>

          {searchResults.length > 0 && (
            <section className="friends-section">
              <h2>Search Results</h2>

              <div className="friends-list">
                {searchResults.map((profile) =>
                  renderProfile(
                    profile,
                    isConnected(profile.id) ? (
                      <button
                        type="button"
                        className="friend-disabled-button"
                        disabled
                      >
                        <UserCheck size={16} />
                        Connected
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="friend-primary-button"
                        onClick={() => sendRequest(profile.id)}
                      >
                        <UserPlus size={16} />
                        Add Friend
                      </button>
                    )
                  )
                )}
              </div>
            </section>
          )}

          {searchTerm.trim() &&
            !searching &&
            searchResults.length === 0 && (
              <p className="friends-empty">
                No users found. Search using another name or username.
              </p>
            )}

          {message && (
            <p className="friends-message">{message}</p>
          )}

          <div className="friends-tabs">
            <button
              className={activeTab === "friends" ? "active" : ""}
              onClick={() => setActiveTab("friends")}
              type="button"
            >
              <Users size={17} />
              My Friends ({friends.length})
            </button>

            <button
              className={activeTab === "requests" ? "active" : ""}
              onClick={() => setActiveTab("requests")}
              type="button"
            >
              <UserPlus size={17} />
              Requests ({requests.length})
            </button>

            <button
              className={activeTab === "sent" ? "active" : ""}
              onClick={() => setActiveTab("sent")}
              type="button"
            >
              Sent ({sentRequests.length})
            </button>
          </div>

          {loading ? (
            <p className="friends-empty">Loading friends...</p>
          ) : (
            <section className="friends-section">
              {activeTab === "friends" && (
                <>
                  <h2>My Friends</h2>

                  {friends.length === 0 ? (
                    <p className="friends-empty">
                      You haven't added any friends yet.
                    </p>
                  ) : (
                    <div className="friends-list">
                      {friends.map((id) => {
                        const profile = getProfile(id);

                        return renderProfile(
                          { ...profile, id },
                          <button
                            type="button"
                            className="friend-remove-button"
                            onClick={() => {
                              if (
                                window.confirm(
                                  "Are you sure you want to remove this friend?"
                                )
                              ) {
                                removeFriend(id);
                              }
                            }}
                          >
                            <UserX size={16} />
                            Remove
                          </button>
                        );
                      })}
                    </div>
                  )}
                </>
              )}

              {activeTab === "requests" && (
                <>
                  <h2>Incoming Requests</h2>

                  {requests.length === 0 ? (
                    <p className="friends-empty">
                      No pending friend requests.
                    </p>
                  ) : (
                    <div className="friends-list friends-request-list">
                      {requests.map((request) =>
                        renderProfile(
                          {
                            ...getProfile(request.requester_id),
                            id: request.requester_id,
                          },
                          <>
                            <button
                              type="button"
                              className="friend-primary-button"
                              onClick={() => acceptRequest(request.id)}
                            >
                              <Check size={16} />
                              Accept
                            </button>

                            <button
                              type="button"
                              className="friend-remove-button"
                              onClick={() => removeRequest(request.id)}
                            >
                              <X size={16} />
                              Decline
                            </button>
                          </>
                        )
                      )}
                    </div>
                  )}
                </>
              )}

              {activeTab === "sent" && (
                <>
                  <h2>Sent Requests</h2>

                  {sentRequests.length === 0 ? (
                    <p className="friends-empty">
                      You haven't sent any requests.
                    </p>
                  ) : (
                    <div className="friends-list">
                      {sentRequests.map((request) =>
                        renderProfile(
                          {
                            ...getProfile(request.recipient_id),
                            id: request.recipient_id,
                          },
                          <button
                            type="button"
                            className="friend-remove-button"
                            onClick={() => removeRequest(request.id)}
                          >
                            <X size={16} />
                            Cancel
                          </button>
                        )
                      )}
                    </div>
                  )}
                </>
              )}
            </section>
          )}
        </main>
      </div>
    </div>
  );
}

export default Friends;
