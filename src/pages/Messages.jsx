import { useEffect, useRef, useState } from "react";
import {
  MessageCircle,
  Send,
  UserCircle,
  Users,
  Search,
  CheckCheck,
} from "lucide-react";

import Sidebar from "../components/layout/Sidebar.jsx";
import Navbar from "../components/layout/Navbar.jsx";
import { supabase } from "../services/supabase.js";
import { useAuth } from "../context/useAuth.js";
import "../styles/Messages.css";

function Messages() {
  const { user } = useAuth();

  const [friends, setFriends] = useState([]);
  const [selectedFriend, setSelectedFriend] = useState(null);
  const [conversationId, setConversationId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [newMessage, setNewMessage] = useState("");
  const [searchTerm, setSearchTerm] = useState("");

  const [onlineUsers, setOnlineUsers] = useState([]);
  const [loadingFriends, setLoadingFriends] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  const messagesEndRef = useRef(null);

  // Load friends and their recent conversation details
  useEffect(() => {
    if (user) {
      fetchFriends();
    }
  }, [user]);

  // Track online users using Supabase Realtime Presence
  useEffect(() => {
    if (!user) return;

    const channel = supabase.channel("connectly-online-users", {
      config: {
        presence: {
          key: user.id,
        },
      },
    });

    const updateOnlineUsers = () => {
      const presenceState = channel.presenceState();

      const onlineIds = Object.values(presenceState)
        .flat()
        .map((presence) => presence.user_id)
        .filter(Boolean);

      setOnlineUsers([...new Set(onlineIds)]);
    };

    channel
      .on("presence", { event: "sync" }, updateOnlineUsers)
      .on("presence", { event: "join" }, updateOnlineUsers)
      .on("presence", { event: "leave" }, updateOnlineUsers)
      .subscribe(async (status) => {
        if (status === "SUBSCRIBED") {
          await channel.track({
            user_id: user.id,
            online_at: new Date().toISOString(),
          });
        }
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user]);

  // Load messages and listen for incoming messages
  useEffect(() => {
    if (!conversationId) {
      setMessages([]);
      return;
    }

    fetchMessages();

    const channel = supabase
      .channel(`messages-${conversationId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
          filter: `conversation_id=eq.${conversationId}`,
        },
        async (payload) => {
          const incomingMessage = payload.new;

          setMessages((previous) => {
            if (previous.some((item) => item.id === incomingMessage.id)) {
              return previous;
            }

            return [...previous, incomingMessage];
          });

          // Automatically mark received messages as read
          if (incomingMessage.sender_id !== user.id) {
            const { error: readError } = await supabase
              .from("messages")
              .update({ read_at: new Date().toISOString() })
              .eq("id", incomingMessage.id)
              .is("read_at", null);

            if (readError) {
              console.error("Mark message read error:", readError.message);
            }

            setMessages((previous) =>
              previous.map((message) =>
                message.id === incomingMessage.id
                  ? {
                      ...message,
                      read_at: new Date().toISOString(),
                    }
                  : message
              )
            );
          }

          fetchFriends();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [conversationId, user]);

  // Scroll to the latest message
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "end",
    });
  }, [messages]);

  // Fetch accepted friends and recent conversations
  const fetchFriends = async () => {
    if (!user) return;

    setLoadingFriends(true);

    const { data: relationships, error: relationshipError } =
      await supabase
        .from("friend_requests")
        .select("requester_id, recipient_id")
        .eq("status", "accepted")
        .or(
          `requester_id.eq.${user.id},recipient_id.eq.${user.id}`
        );

    if (relationshipError) {
      console.error("Friends error:", relationshipError.message);
      setError("Unable to load your friends.");
      setLoadingFriends(false);
      return;
    }

    const friendIds = [
      ...new Set(
        (relationships || []).map((relationship) =>
          relationship.requester_id === user.id
            ? relationship.recipient_id
            : relationship.requester_id
        )
      ),
    ];

    if (friendIds.length === 0) {
      setFriends([]);
      setLoadingFriends(false);
      return;
    }

    const { data: profiles, error: profileError } = await supabase
      .from("profiles")
      .select("id, full_name, username, avatar_url")
      .in("id", friendIds);

    if (profileError) {
      console.error("Friend profiles error:", profileError.message);
      setError("Unable to load friend profiles.");
      setLoadingFriends(false);
      return;
    }

    // Find conversations belonging to the current user
    const { data: myParticipations, error: participationError } =
      await supabase
        .from("conversation_participants")
        .select("conversation_id")
        .eq("user_id", user.id);

    if (participationError) {
      console.error(
        "Conversation list error:",
        participationError.message
      );
    }

    const conversationIds = [
      ...new Set(
        (myParticipations || []).map((item) => item.conversation_id)
      ),
    ];

    let conversationByFriend = {};

    if (conversationIds.length > 0) {
      const { data: participants, error: participantsError } =
        await supabase
          .from("conversation_participants")
          .select("conversation_id, user_id")
          .in("conversation_id", conversationIds);

      if (participantsError) {
        console.error(
          "Conversation participants error:",
          participantsError.message
        );
      }

      (participants || []).forEach((participant) => {
        if (participant.user_id !== user.id) {
          conversationByFriend[participant.user_id] =
            participant.conversation_id;
        }
      });
    }

    const conversationList = Object.values(conversationByFriend);
    const uniqueConversationIds = [...new Set(conversationList)];

    let lastMessageByConversation = {};
    let unreadByConversation = {};

    if (uniqueConversationIds.length > 0) {
      const { data: recentMessages, error: recentError } = await supabase
        .from("messages")
        .select("id, conversation_id, sender_id, content, created_at")
        .in("conversation_id", uniqueConversationIds)
        .order("created_at", { ascending: false });

      if (recentError) {
        console.error("Recent messages error:", recentError.message);
      } else {
        (recentMessages || []).forEach((message) => {
          if (!lastMessageByConversation[message.conversation_id]) {
            lastMessageByConversation[message.conversation_id] = message;
          }
        });
      }

      const { data: unreadMessages, error: unreadError } = await supabase
        .from("messages")
        .select("id, conversation_id")
        .in("conversation_id", uniqueConversationIds)
        .neq("sender_id", user.id)
        .is("read_at", null);

      if (unreadError) {
        console.error("Unread messages error:", unreadError.message);
      } else {
        (unreadMessages || []).forEach((message) => {
          unreadByConversation[message.conversation_id] =
            (unreadByConversation[message.conversation_id] || 0) + 1;
        });
      }
    }

    const enrichedFriends = (profiles || []).map((friend) => {
      const friendConversationId = conversationByFriend[friend.id];

      return {
        ...friend,
        conversation_id: friendConversationId || null,
        last_message: friendConversationId
          ? lastMessageByConversation[friendConversationId] || null
          : null,
        unread_count: friendConversationId
          ? unreadByConversation[friendConversationId] || 0
          : 0,
      };
    });

    enrichedFriends.sort((a, b) => {
      const aTime = a.last_message
        ? new Date(a.last_message.created_at).getTime()
        : 0;

      const bTime = b.last_message
        ? new Date(b.last_message.created_at).getTime()
        : 0;

      return bTime - aTime;
    });

    setFriends(enrichedFriends);
    setLoadingFriends(false);
  };

  // Open or create a conversation
  const openConversation = async (friend) => {
    setSelectedFriend(friend);
    setConversationId(null);
    setMessages([]);
    setError("");
    setLoadingMessages(true);

    const { data, error: conversationError } = await supabase.rpc(
      "start_conversation",
      {
        friend_user_id: friend.id,
      }
    );

    if (conversationError) {
      console.error(
        "Start conversation error:",
        conversationError.message
      );

      setError("Unable to open this conversation.");
      setLoadingMessages(false);
      setSelectedFriend(null);
      return;
    }

    setConversationId(data);
  };

  // Fetch messages and mark received messages as read
  const fetchMessages = async () => {
    if (!conversationId) return;

    setLoadingMessages(true);
    setError("");

    const { data, error: messagesError } = await supabase
      .from("messages")
      .select("*")
      .eq("conversation_id", conversationId)
      .order("created_at", { ascending: true });

    if (messagesError) {
      console.error("Fetch messages error:", messagesError.message);
      setError("Unable to load messages.");
      setLoadingMessages(false);
      return;
    }

    const unreadIds = (data || [])
      .filter(
        (message) =>
          message.sender_id !== user.id && !message.read_at
      )
      .map((message) => message.id);

    if (unreadIds.length > 0) {
      const readAt = new Date().toISOString();

      const { error: readError } = await supabase
        .from("messages")
        .update({ read_at: readAt })
        .in("id", unreadIds);

      if (readError) {
        console.error("Mark messages read error:", readError.message);
      } else {
        data.forEach((message) => {
          if (unreadIds.includes(message.id)) {
            message.read_at = readAt;
          }
        });
      }
    }

    setMessages(data || []);
    setLoadingMessages(false);
    fetchFriends();
  };

  // Send a message
  const sendMessage = async (event) => {
    event.preventDefault();

    const content = newMessage.trim();

    if (!content || !conversationId || sending) {
      return;
    }

    setSending(true);
    setError("");

    const { data, error: sendError } = await supabase
      .from("messages")
      .insert({
        conversation_id: conversationId,
        sender_id: user.id,
        content,
      })
      .select()
      .single();

    if (sendError) {
      console.error("Send message error:", sendError.message);
      setError("Message could not be sent. Please try again.");
      setSending(false);
      return;
    }

    setMessages((previous) => {
      if (previous.some((item) => item.id === data.id)) {
        return previous;
      }

      return [...previous, data];
    });

    setNewMessage("");
    setSending(false);
    fetchFriends();
  };

  const getFriendName = (friend) =>
    friend?.full_name || friend?.username || "Connectly User";

  const formatMessageTime = (date) =>
    new Date(date).toLocaleTimeString("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
    });

  const formatConversationTime = (date) => {
    if (!date) return "";

    const messageDate = new Date(date);
    const today = new Date();

    if (messageDate.toDateString() === today.toDateString()) {
      return formatMessageTime(date);
    }

    return messageDate.toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
    });
  };

  const filteredFriends = friends.filter((friend) =>
    getFriendName(friend)
      .toLowerCase()
      .includes(searchTerm.toLowerCase()) ||
    (friend.username || "")
      .toLowerCase()
      .includes(searchTerm.toLowerCase())
  );

  const isOnline = (friendId) => onlineUsers.includes(friendId);

  return (
    <div className="dashboard-layout">
      <Sidebar />

      <div className="dashboard-content">
        <Navbar />

        <main className="dashboard-main messages-main">
          <div className="messages-heading">
            <h1>Messages</h1>
            <p>Chat privately with your friends.</p>
          </div>

          <div className="messaging-container">
            <aside className="chat-friends-panel">
              <div className="chat-panel-heading">
                <Users size={20} />
                <h3>Chats</h3>
                <span className="chat-count">{friends.length}</span>
              </div>

              <div className="chat-search">
                <Search size={17} />
                <input
                  type="text"
                  placeholder="Search friends..."
                  value={searchTerm}
                  onChange={(event) => setSearchTerm(event.target.value)}
                />
              </div>

              {loadingFriends ? (
                <p className="chat-empty-text">Loading conversations...</p>
              ) : filteredFriends.length === 0 ? (
                <p className="chat-empty-text">
                  {friends.length === 0
                    ? "You have no accepted friends yet."
                    : "No friends found."}
                </p>
              ) : (
                <div className="chat-friends-list">
                  {filteredFriends.map((friend) => (
                    <button
                      type="button"
                      key={friend.id}
                      className={`chat-friend ${
                        selectedFriend?.id === friend.id ? "selected" : ""
                      }`}
                      onClick={() => openConversation(friend)}
                    >
                      <div className="chat-avatar-wrap">
                        {friend.avatar_url ? (
                          <img
                            src={friend.avatar_url}
                            alt={getFriendName(friend)}
                            className="chat-friend-avatar"
                          />
                        ) : (
                          <UserCircle
                            size={42}
                            className="chat-friend-placeholder"
                          />
                        )}

                        <span
                          className={`online-indicator ${
                            isOnline(friend.id) ? "online" : ""
                          }`}
                        />
                      </div>

                      <span className="chat-friend-details">
                        <strong>{getFriendName(friend)}</strong>
                        <small className="chat-last-message">
                          {friend.last_message
                            ? friend.last_message.sender_id === user.id
                              ? `You: ${friend.last_message.content}`
                              : friend.last_message.content
                            : friend.username
                              ? `@${friend.username}`
                              : "Connectly friend"}
                        </small>
                      </span>

                      <span className="chat-friend-meta">
                        {friend.last_message && (
                          <small className="chat-message-time">
                            {formatConversationTime(
                              friend.last_message.created_at
                            )}
                          </small>
                        )}

                        {friend.unread_count > 0 && (
                          <span className="unread-badge">
                            {friend.unread_count > 99
                              ? "99+"
                              : friend.unread_count}
                          </span>
                        )}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </aside>

            <section className="chat-window">
              {!selectedFriend ? (
                <div className="chat-welcome">
                  <div className="chat-welcome-icon">
                    <MessageCircle size={38} />
                  </div>
                  <h2>Your messages</h2>
                  <p>Select a friend to start chatting.</p>
                </div>
              ) : (
                <>
                  <div className="chat-header">
                    <div className="chat-avatar-wrap">
                      {selectedFriend.avatar_url ? (
                        <img
                          src={selectedFriend.avatar_url}
                          alt={getFriendName(selectedFriend)}
                          className="chat-friend-avatar"
                        />
                      ) : (
                        <UserCircle
                          size={42}
                          className="chat-friend-placeholder"
                        />
                      )}

                      <span
                        className={`online-indicator ${
                          isOnline(selectedFriend.id) ? "online" : ""
                        }`}
                      />
                    </div>

                    <div className="chat-header-details">
                      <strong>{getFriendName(selectedFriend)}</strong>
                      <small>
                        {isOnline(selectedFriend.id)
                          ? "Online"
                          : selectedFriend.username
                            ? `@${selectedFriend.username}`
                            : "Connectly friend"}
                      </small>
                    </div>
                  </div>

                  <div className="chat-messages">
                    {loadingMessages ? (
                      <p className="chat-empty-text">Loading messages...</p>
                    ) : messages.length === 0 ? (
                      <div className="chat-empty-conversation">
                        <MessageCircle size={38} />
                        <h3>Start a conversation</h3>
                        <p>Send your first message to this friend.</p>
                      </div>
                    ) : (
                      messages.map((message) => (
                        <div
                          key={message.id}
                          className={`message-row ${
                            message.sender_id === user.id
                              ? "my-message-row"
                              : "their-message-row"
                          }`}
                        >
                          <div
                            className={`message-bubble ${
                              message.sender_id === user.id
                                ? "my-message"
                                : "their-message"
                            }`}
                          >
                            <p
                              style={
                                message.sender_id === user.id
                                  ? { color: "#ffffff" }
                                  : undefined
                              }
                            >
                              {message.content}
                            </p>

                            <span className="message-time">
                              {formatMessageTime(message.created_at)}
                              {message.sender_id === user.id && (
                                <CheckCheck
                                  size={13}
                                  className="message-read-icon"
                                />
                              )}
                            </span>
                          </div>
                        </div>
                      ))
                    )}

                    <div ref={messagesEndRef} />
                  </div>

                  <form className="chat-input-area" onSubmit={sendMessage}>
                    <input
                      type="text"
                      value={newMessage}
                      onChange={(event) =>
                        setNewMessage(event.target.value)
                      }
                      placeholder="Write a message..."
                      maxLength={5000}
                      disabled={!conversationId || loadingMessages}
                    />

                    <button
                      type="submit"
                      disabled={
                        !newMessage.trim() ||
                        sending ||
                        !conversationId ||
                        loadingMessages
                      }
                      aria-label="Send message"
                    >
                      <Send size={19} />
                    </button>
                  </form>
                </>
              )}
            </section>
          </div>

          {error && <p className="error-message">{error}</p>}
        </main>
      </div>
    </div>
  );
}

export default Messages;
