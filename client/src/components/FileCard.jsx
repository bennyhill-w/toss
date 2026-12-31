export default function FileCard({ file, url }) {
  const { type, name, size } = file;
  const label =
    size < 1024 * 1024
      ? `${Math.ceil(size / 1024)} KB`
      : `${(size / 1024 / 1024).toFixed(1)} MB`;
  return (
    <div>
      {/^(image\/(png|jpeg|gif|webp))$/.test(type) && (
        <img src={url} alt={name} width="200" />
      )}
      {/^(video\/(mp4|webm))$/.test(type) && (
        <video src={url} controls width="300" />
      )}
      {/^(audio\/(mpeg|mp4|wav|ogg|webm))$/.test(type) && (
        <audio src={url} controls />
      )}
      <p>
        {name} ({label})
      </p>
      <a href={url} download={name}>
        Save
      </a>
    </div>
  );
}
