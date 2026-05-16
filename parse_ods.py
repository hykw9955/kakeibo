import zipfile
import xml.etree.ElementTree as ET
import sys
import json

def parse_ods(file_path):
    namespaces = {
        'table': 'urn:oasis:names:tc:opendocument:xmlns:table:1.0',
        'text': 'urn:oasis:names:tc:opendocument:xmlns:text:1.0',
        'office': 'urn:oasis:names:tc:opendocument:xmlns:office:1.0'
    }

    try:
        with zipfile.ZipFile(file_path, 'r') as z:
            content_xml = z.read('content.xml')
            root = ET.fromstring(content_xml)
            
            body = root.find('office:body', namespaces)
            spreadsheet = body.find('office:spreadsheet', namespaces)
            
            result = {}
            for table in spreadsheet.findall('table:table', namespaces):
                sheet_name = table.get(f"{{{namespaces['table']}}}name")
                sheet_data = []
                
                for row in table.findall('table:table-row', namespaces):
                    row_data = []
                    for cell in row.findall('table:table-cell', namespaces):
                        # Handle repeated cells
                        repeated = int(cell.get(f"{{{namespaces['table']}}}number-columns-repeated", 1))
                        
                        cell_info = {}
                        formula = cell.get(f"{{{namespaces['table']}}}formula")
                        if formula:
                            cell_info['formula'] = formula
                            
                        text_nodes = cell.findall('.//text:p', namespaces)
                        if text_nodes:
                            text_content = ' '.join([node.text for node in text_nodes if node.text])
                            cell_info['text'] = text_content
                        
                        # Only add if there's content to avoid massive empty grids
                        for _ in range(repeated):
                            if cell_info:
                                row_data.append(dict(cell_info)) # copy
                            else:
                                row_data.append(None)
                    
                    # Trim trailing Nones to save space
                    while row_data and row_data[-1] is None:
                        row_data.pop()
                        
                    if row_data:
                        sheet_data.append(row_data)
                
                if sheet_data:
                    result[sheet_name] = sheet_data
                    
            print(json.dumps(result, ensure_ascii=False, indent=2))
            
    except Exception as e:
        print(f"Error parsing ODS: {e}")
        sys.exit(1)

if __name__ == '__main__':
    if len(sys.argv) != 2:
        print("Usage: python parse_ods.py <path_to_ods>")
        sys.exit(1)
    parse_ods(sys.argv[1])
