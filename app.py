import os
import shutil
import pypandoc
import patoolib
from flask import Flask, render_template, request, send_file
from moviepy import VideoFileClip
from PIL import Image
import img2pdf

app = Flask(__name__)
UPLOAD_FOLDER = 'uploads'
os.makedirs(UPLOAD_FOLDER, exist_ok=True)

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/convert', methods=['POST'])
def convert():
    file = request.files['file']
    category = request.form['category'] 
    target_format = request.form['format']
    
    if not file:
        return "No file uploaded"
    
    input_path = os.path.join(UPLOAD_FOLDER, file.filename)
    file.save(input_path)
    
    base_name = os.path.splitext(file.filename)[0]
    output_filename = f"{base_name}.{target_format.lower()}"
    output_path = os.path.join(UPLOAD_FOLDER, output_filename)

    try:
        if category == 'image':
            if target_format == 'pdf':
                try:
                    with open(output_path, "wb") as f:
                        f.write(img2pdf.convert(input_path))
                except ImportError:
                    img = Image.open(input_path)
                    if img.mode == 'RGBA':
                        img = img.convert('RGB')
                    img.save(output_path, 'PDF', resolution=100.0)
            else:
                # Regular image conversion
                img = Image.open(input_path)
                if target_format in ['jpg', 'jpeg']:
                    if img.mode == 'RGBA':
                        img = img.convert('RGB')
                    img.save(output_path, 'JPEG')
                elif target_format == 'png':
                    img.save(output_path, 'PNG')
                elif target_format == 'webp':
                    img.save(output_path, 'WEBP')
                elif target_format == 'ico':
                    img.save(output_path, 'ICO')
                else:
                    img.save(output_path)

        elif category == 'video':
            video = VideoFileClip(input_path)
            if target_format == 'mp3':
                video.audio.write_audiofile(output_path)
            else:
                video.write_videofile(output_path, codec="libx264")
            video.close()

        elif category == 'doc':
            file_ext = os.path.splitext(input_path)[1].lower()
    
            if file_ext == '.pdf' and target_format == 'txt':
                try:
                    import PyPDF2
                    with open(input_path, 'rb') as pdf_file:
                        pdf_reader = PyPDF2.PdfReader(pdf_file)
                        text_content = []
                        for page in pdf_reader.pages:
                            page_text = page.extract_text()
                            if page_text:
                                text_content.append(page_text)
                        
                        with open(output_path, 'w', encoding='utf-8') as txt_file:
                            txt_file.write('\n'.join(text_content))
                except ImportError:
                    try:
                        import pdfplumber
                        with pdfplumber.open(input_path) as pdf:
                            text_content = []
                            for page in pdf.pages:
                                page_text = page.extract_text()
                                if page_text:
                                    text_content.append(page_text)
                        
                        with open(output_path, 'w', encoding='utf-8') as txt_file:
                            txt_file.write('\n'.join(text_content))
                    except ImportError:
                        return "Error: Please install PyPDF2 or pdfplumber for PDF to TXT conversion"
    
            elif file_ext == '.pdf' and target_format == 'docx':
                from pdf2docx import Converter
                cv = Converter(input_path)
                cv.convert(output_path, start=0, end=None)
                cv.close()
            
            elif file_ext in ['.jpg', '.jpeg', '.png', '.webp', '.bmp'] and target_format == 'pdf':
                img = Image.open(input_path)
                if img.mode == 'RGBA':
                    img = img.convert('RGB')
                img.save(output_path, 'PDF')
    
            else:
                pypandoc.convert_file(input_path, target_format, outputfile=output_path)

        elif category == 'archive':
            extract_dir = os.path.join(UPLOAD_FOLDER, "temp_extract")
            if os.path.exists(extract_dir): 
                shutil.rmtree(extract_dir)
            os.makedirs(extract_dir)
            
            patoolib.extract_archive(input_path, outdir=extract_dir)
            patoolib.create_archive(output_path, (extract_dir,))
            shutil.rmtree(extract_dir)

        return send_file(output_path, as_attachment=True)
    
    except Exception as e:
        return f"Conversion Error: {e}"
    finally:
        # Clean up the original uploaded file
        if os.path.exists(input_path): 
            os.remove(input_path)
        # Clean up output file after sending (optional)
        if os.path.exists(output_path) and 'output_path' in locals():
            try:
                os.remove(output_path)
            except:
                pass

if __name__ == '__main__':
    app.run(debug=True, port=5000)