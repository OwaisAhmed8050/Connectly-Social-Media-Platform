
import { useEffect, useRef, useState } from "react";
import { Image, Send, X } from "lucide-react";

function CreatePost({ onCreatePost }) {
  const [postText, setPostText] = useState("");
  const [selectedImage, setSelectedImage] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [posting, setPosting] = useState(false);

  const fileInputRef = useRef(null);

  const MAX_CHARACTERS = 5000;
  const MAX_IMAGE_SIZE = 5 * 1024 * 1024;

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const handleImageChange = (event) => {
    const file = event.target.files?.[0];

    if (!file) return;

    if (!file.type.startsWith("image/")) {
      alert("Please select a valid image.");
      event.target.value = "";
      return;
    }

    if (file.size > MAX_IMAGE_SIZE) {
      alert("Image size must be 5 MB or less.");
      event.target.value = "";
      return;
    }

    setSelectedImage(file);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const removeImage = () => {
    setSelectedImage(null);
    setPreviewUrl("");

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handlePost = async () => {
    if (!postText.trim() && !selectedImage) {
      alert("Please write something or select an image.");
      return;
    }

    if (postText.length > MAX_CHARACTERS) return;

    setPosting(true);

    try {
      const success = await onCreatePost(
        postText.trim(),
        selectedImage
      );

      if (success) {
        setPostText("");
        removeImage();
      }
    } catch (error) {
      console.error("Post creation error:", error);
      alert("Something went wrong while publishing your post.");
    } finally {
      setPosting(false);
    }
  };

  return (
    <div className="create-post">
      <h3>Create a post</h3>

      <textarea
        placeholder="What's on your mind?"
        value={postText}
        onChange={(event) => setPostText(event.target.value)}
        maxLength={MAX_CHARACTERS}
        disabled={posting}
      />

      <div className="create-post-character-count">
        <span
          className={
            postText.length >= MAX_CHARACTERS
              ? "character-limit-reached"
              : ""
          }
        >
          {postText.length}/{MAX_CHARACTERS} characters
        </span>
      </div>

      {previewUrl && (
        <div className="post-image-preview">
          <img
            src={previewUrl}
            alt="Selected post preview"
          />

          <button
            type="button"
            onClick={removeImage}
            aria-label="Remove selected image"
            className="remove-preview-button"
            disabled={posting}
          >
            <X size={18} />
          </button>
        </div>
      )}

      <div className="create-post-actions">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          hidden
          onChange={handleImageChange}
        />

        <button
          className="photo-button"
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={posting}
        >
          <Image size={18} />
          Photo
        </button>

        <button
          className="post-button"
          type="button"
          onClick={handlePost}
          disabled={
            posting ||
            (!postText.trim() && !selectedImage)
          }
        >
          <Send size={17} />
          {posting ? "Publishing..." : "Post"}
        </button>
      </div>
    </div>
  );
}

export default CreatePost;
