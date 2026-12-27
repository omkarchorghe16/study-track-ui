import { TestBed } from '@angular/core/testing';
import { YoutubeLinkComponent, youtubeSearchUrl } from './youtube-link.component';

describe('YouTube link', () => {
  it('joins the words with + and escapes the rest', () => {
    expect(youtubeSearchUrl('concurrent  hashmap ')).toBe('https://www.youtube.com/results?search_query=concurrent+hashmap');
    expect(youtubeSearchUrl('What is C++ & <T>?')).toBe('https://www.youtube.com/results?search_query=What+is+C%2B%2B+%26+%3CT%3E%3F');
    expect(youtubeSearchUrl('a'.repeat(500))).toHaveLength('https://www.youtube.com/results?search_query='.length + 200);
  });

  it('opens in a new tab and says what it searches for', () => {
    const fixture = TestBed.createComponent(YoutubeLinkComponent);
    fixture.componentRef.setInput('query', 'Java Maps');
    fixture.detectChanges();
    const link = (fixture.nativeElement as HTMLElement).querySelector('a')!;
    expect(link.href).toContain('search_query=Java+Maps');
    expect(link.target).toBe('_blank');
    expect(link.rel).toBe('noopener noreferrer');
    expect(link.getAttribute('aria-label')).toBe('Search YouTube for Java Maps (opens in a new tab)');
  });
});
