'use client';

export default function ProfilePhoto() {
  return (
    <div className="flex-shrink-0">
      <div className="relative">
        <div className="absolute -inset-1 bg-gradient-to-r from-purple-600 to-blue-600 rounded-2xl blur opacity-25"></div>
        <div className="relative w-48 h-48 md:w-56 md:h-56 rounded-2xl overflow-hidden bg-gradient-to-br from-purple-100 to-blue-100 dark:from-purple-900/30 dark:to-blue-900/30 border-2 border-white dark:border-gray-700 shadow-xl">
          <img
            src="/profile-photo.jpg"
            alt="Karol Wojtulewicz"
            className="w-full h-full object-cover"
            onError={(e) => {
              // Fallback if image doesn't exist
              e.currentTarget.style.display = 'none';
              e.currentTarget.parentElement!.innerHTML = `
                <div class="w-full h-full flex items-center justify-center bg-gradient-to-br from-purple-500 to-blue-600">
                  <span class="text-white text-6xl font-bold">KW</span>
                </div>
              `;
            }}
          />
        </div>
      </div>
    </div>
  );
}
