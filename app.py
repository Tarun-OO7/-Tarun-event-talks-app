import os
import datetime
import logging
import requests
import xml.etree.ElementTree as ET
from flask import Flask, render_template, jsonify, request
from bs4 import BeautifulSoup

# Setup logging
logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

app = Flask(__name__)

# Cache store
cache = {
    'data': None,
    'last_updated': None
}

NAMESPACE = {'atom': 'http://www.w3.org/2005/Atom'}

def clean_and_absolute_links(html_content):
    """Ensure all links inside release notes are absolute."""
    if not html_content:
        return ""
    soup = BeautifulSoup(html_content, 'html.parser')
    for a in soup.find_all('a', href=True):
        href = a['href']
        if href.startswith('/'):
            a['href'] = 'https://cloud.google.com' + href
    return str(soup)

def parse_release_notes():
    """Fetch and parse BigQuery Release notes Atom XML feed."""
    url = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"
    logger.info(f"Fetching release notes feed from {url}")
    
    # Using a browser user-agent to prevent blocks
    headers = {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
    }
    response = requests.get(url, headers=headers, timeout=15)
    response.raise_for_status()
    
    # Parse the Atom XML
    root = ET.fromstring(response.content)
    entries = []
    
    for entry_idx, entry in enumerate(root.findall('atom:entry', NAMESPACE)):
        # Extract metadata
        title = entry.find('atom:title', NAMESPACE)
        title_text = title.text.strip() if title is not None else "Unknown Date"
        
        updated = entry.find('atom:updated', NAMESPACE)
        updated_text = updated.text.strip() if updated is not None else ""
        
        # Link
        link_elem = entry.find("atom:link[@rel='alternate']", NAMESPACE)
        if link_elem is None:
            link_elem = entry.find("atom:link", NAMESPACE)
        link = link_elem.attrib.get('href', '') if link_elem is not None else ''
        
        # HTML Content
        content_elem = entry.find('atom:content', NAMESPACE)
        content_html = content_elem.text if content_elem is not None else ''
        
        if not content_html:
            continue
            
        soup = BeautifulSoup(content_html, 'html.parser')
        h3s = soup.find_all('h3')
        
        if not h3s:
            # Entire content as one entry
            clean_html = clean_and_absolute_links(str(soup))
            text_content = soup.get_text().strip()
            entries.append({
                'id': f"entry_{entry_idx}_0",
                'date': title_text,
                'updated': updated_text,
                'link': link,
                'type': 'Update',
                'html': clean_html,
                'text': text_content
            })
        else:
            for idx, h3 in enumerate(h3s):
                update_type = h3.get_text().strip()
                
                # Gather all elements following this h3 until the next h3
                sibling_html = []
                sibling_text_list = []
                sibling = h3.next_sibling
                
                while sibling and sibling.name != 'h3':
                    if sibling.name:  # valid html element
                        sibling_html.append(str(sibling))
                        sibling_text_list.append(sibling.get_text())
                    elif isinstance(sibling, str) and sibling.strip():
                        # Standard string text
                        sibling_html.append(sibling)
                        sibling_text_list.append(sibling)
                    sibling = sibling.next_sibling
                
                html_body = "".join(sibling_html)
                clean_html = clean_and_absolute_links(html_body)
                text_body = " ".join(sibling_text_list).strip()
                # Clean up whitespace
                text_body = " ".join(text_body.split())
                
                entries.append({
                    'id': f"entry_{entry_idx}_{idx}",
                    'date': title_text,
                    'updated': updated_text,
                    'link': link,
                    'type': update_type,
                    'html': clean_html,
                    'text': text_body
                })
                
    return entries

def get_release_notes_data(force_refresh=False):
    """Retrieve data from cache or fetch new data."""
    now = datetime.datetime.now(datetime.timezone.utc)
    
    if not force_refresh and cache['data'] is not None and cache['last_updated'] is not None:
        # 1-hour cache
        if (now - cache['last_updated']).total_seconds() < 3600:
            logger.info("Serving release notes from memory cache.")
            return cache['data'], cache['last_updated'], False
            
    # Fetch fresh
    try:
        data = parse_release_notes()
        cache['data'] = data
        cache['last_updated'] = now
        logger.info(f"Successfully fetched {len(data)} release note entries.")
        return data, now, True
    except Exception as e:
        logger.error(f"Error fetching release notes: {e}", exc_info=True)
        if cache['data'] is not None:
            logger.info("Serving stale data from cache after fetch failure.")
            return cache['data'], cache['last_updated'], False
        raise e

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/notes')
def get_notes():
    force_refresh = request.args.get('refresh', 'false').lower() == 'true'
    try:
        notes, last_updated, fetched_fresh = get_release_notes_data(force_refresh)
        return jsonify({
            'notes': notes,
            'last_updated': last_updated.isoformat(),
            'fetched_fresh': fetched_fresh
        })
    except Exception as e:
        return jsonify({
            'error': 'Failed to retrieve release notes.',
            'details': str(e)
        }), 500

if __name__ == '__main__':
    # Default port for development
    app.run(host='0.0.0.0', port=5000, debug=True)
